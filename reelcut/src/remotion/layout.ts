import type {Caption, EditorProps, Segment, Transition} from './types';
import {FPS} from './types';

export type PlacedSegment = Segment & {
  index: number;
  /** First frame of this segment in the output. */
  from: number;
  durationInFrames: number;
  /** Frame offset into the source video. */
  trimBefore: number;
  /** Transition into the next segment (already clamped), if any. */
  transitionOut: Transition | null;
};

export type Layout = {
  segments: PlacedSegment[];
  durationInFrames: number;
};

export const MIN_SEGMENT_FRAMES = 2;

export const layoutSegments = (
  segments: Segment[],
  transitions: Record<string, Transition>,
): Layout => {
  const active = segments.filter((s) => !s.disabled && s.end - s.start > 0);
  const durations = active.map((s) =>
    Math.max(MIN_SEGMENT_FRAMES, Math.round((s.end - s.start) * FPS)),
  );

  const placed: PlacedSegment[] = [];
  let cursor = 0;
  active.forEach((seg, i) => {
    const dur = durations[i];
    let transitionOut: Transition | null = null;
    const t = transitions[seg.id];
    if (t && t.type !== 'cut' && i < active.length - 1) {
      // A transition may not be longer than either neighbouring clip.
      const max = Math.min(dur, durations[i + 1]) - 1;
      const frames = Math.min(t.frames, max);
      if (frames >= 2) {
        transitionOut = {type: t.type, frames};
      }
    }
    placed.push({
      ...seg,
      index: i,
      from: cursor,
      durationInFrames: dur,
      trimBefore: Math.round(seg.start * FPS),
      transitionOut,
    });
    cursor += dur - (transitionOut?.frames ?? 0);
  });

  const last = placed[placed.length - 1];
  return {
    segments: placed,
    durationInFrames: last ? last.from + last.durationInFrames : FPS,
  };
};

/** Maps a time in the source video (seconds) to an output frame, or null if it was cut. */
export const sourceToOutputFrame = (layout: Layout, sourceSec: number): number | null => {
  for (const seg of layout.segments) {
    if (sourceSec >= seg.start && sourceSec < seg.end) {
      return seg.from + Math.round((sourceSec - seg.start) * FPS);
    }
  }
  return null;
};

/** Maps an output frame back to the source time (seconds). */
export const outputFrameToSource = (layout: Layout, frame: number): number | null => {
  // Later segments win during a transition overlap: that is the clip coming in.
  for (let i = layout.segments.length - 1; i >= 0; i--) {
    const seg = layout.segments[i];
    if (frame >= seg.from && frame < seg.from + seg.durationInFrames) {
      return seg.start + (frame - seg.from) / FPS;
    }
  }
  return null;
};

export type OutputWord = {
  /** Index into the project's captions array (so edits go back to the right word). */
  index: number;
  text: string;
  from: number;
  to: number;
};

export const mapCaptions = (layout: Layout, captions: Caption[]): OutputWord[] => {
  const out: OutputWord[] = [];
  captions.forEach((c, index) => {
    const text = c.text.trim();
    if (!text) return;
    const startSec = c.startMs / 1000;
    const seg = layout.segments.find((s) => startSec >= s.start && startSec < s.end);
    if (!seg) return;
    const from = seg.from + Math.round((startSec - seg.start) * FPS);
    const endSec = Math.min(c.endMs / 1000, seg.end);
    const to = Math.max(from + 2, seg.from + Math.round((endSec - seg.start) * FPS));
    out.push({index, text, from, to});
  });
  out.sort((a, b) => a.from - b.from);
  return out;
};

export type CaptionPage = {
  from: number;
  to: number;
  words: OutputWord[];
};

const endsSentence = (w: string) => /[.!?,;:]$/.test(w);

/**
 * Groups words for display. "single" shows one word at a time,
 * "group" shows up to 3 words with the spoken word highlighted.
 */
export const paginate = (words: OutputWord[], mode: 'single' | 'group'): CaptionPage[] => {
  const pages: CaptionPage[] = [];
  const maxWords = mode === 'single' ? 1 : 3;
  let current: OutputWord[] = [];
  const flush = () => {
    if (current.length === 0) return;
    pages.push({from: current[0].from, to: current[current.length - 1].to, words: current});
    current = [];
  };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (
      current.length >= maxWords ||
      (prev && w.from - prev.to > 9) ||
      (prev && current.length > 0 && endsSentence(prev.text))
    ) {
      flush();
    }
    current.push(w);
  });
  flush();

  // Hold each page until the next one starts if the gap is short, so captions don't flicker.
  for (let i = 0; i < pages.length; i++) {
    const next = pages[i + 1];
    if (next && next.from - pages[i].to < 12) {
      pages[i].to = next.from;
    } else {
      pages[i].to += 4;
    }
  }
  return pages;
};

export const getDuration = (props: Pick<EditorProps, 'segments' | 'transitions'>) =>
  layoutSegments(props.segments, props.transitions).durationInFrames;
