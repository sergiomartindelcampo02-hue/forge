import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {mapCaptions, type Layout, type PlacedSegment} from '../remotion/layout';
import {FPS} from '../remotion/types';
import type {EditState} from './api';
import type {Selection} from './Editor';

type Props = {
  state: EditState;
  update: (fn: (s: EditState) => EditState, opts?: {commit?: boolean}) => void;
  settle: () => void;
  layout: Layout;
  duration: number;
  frame: number;
  seek: (f: number) => void;
  peaks: number[];
  selection: Selection;
  select: (s: Selection) => void;
};

const LABEL_W = 92;

const GRAPHIC_NAMES = {hook: 'Hook', 'lower-third': 'Name tag', keyword: 'Keyword', cta: 'Follow prompt'} as const;
const ZOOM_NAMES = {punch: 'Punch', smooth: 'Smooth', push: 'Push'} as const;

export const Timeline = ({state, update, settle, layout, duration, frame, seek, peaks, selection, select}: Props) => {
  const scroller = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(900);
  const [zoom, setZoom] = useState(1);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth - LABEL_W - 24));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ppf = Math.max(0.2, (viewW / duration) * zoom); // pixels per frame
  const totalW = duration * ppf;
  const x = (f: number) => f * ppf;

  // Keep the playhead visible while playing when zoomed in.
  useEffect(() => {
    const el = scroller.current;
    if (!el || zoom <= 1) return;
    const px = x(frame) + LABEL_W;
    if (px < el.scrollLeft + LABEL_W || px > el.scrollLeft + el.clientWidth - 40) {
      el.scrollLeft = px - LABEL_W - 40;
    }
  }, [frame]); // eslint-disable-line react-hooks/exhaustive-deps

  const words = useMemo(() => mapCaptions(layout, state.captions), [layout, state.captions]);

  const frameFromEvent = (e: React.PointerEvent | React.MouseEvent) => {
    const lane = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return (e.clientX - lane.left) / ppf;
  };

  const onLanePointerDown = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return;
    select(null);
    seek(frameFromEvent(e));
    const lane = e.currentTarget as HTMLElement;
    lane.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => seek((ev.clientX - lane.getBoundingClientRect().left) / ppf);
    const up = () => {
      lane.removeEventListener('pointermove', move);
      lane.removeEventListener('pointerup', up);
    };
    lane.addEventListener('pointermove', move);
    lane.addEventListener('pointerup', up);
  };

  /** Drag to move, drag the right edge to resize. Used by zoom and graphics items. */
  const startDrag = (e: React.PointerEvent, kind: 'zoom' | 'graphic', id: string, from: number, dur: number) => {
    e.stopPropagation();
    select({kind, id});
    const resize = (e.target as HTMLElement).classList.contains('item-handle');
    const startX = e.clientX;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let moved = false;
    const move = (ev: PointerEvent) => {
      const df = Math.round((ev.clientX - startX) / ppf);
      if (df === 0 && !moved) return;
      moved = true;
      const patch = resize
        ? {duration: Math.max(6, Math.min(duration - from, dur + df))}
        : {from: Math.max(0, Math.min(duration - dur, from + df))};
      update(
        (s) =>
          kind === 'zoom'
            ? {...s, zooms: s.zooms.map((z) => (z.id === id ? {...z, ...patch} : z))}
            : {...s, graphics: s.graphics.map((g) => (g.id === id ? {...g, ...patch} : g))},
        {commit: false},
      );
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      if (moved) settle();
      else seek(from);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const tickEvery = ppf * FPS > 60 ? 1 : ppf * FPS > 22 ? 2 : ppf * FPS > 9 ? 5 : 10;
  const ticks: number[] = [];
  for (let s = 0; s * FPS < duration; s += tickEvery) ticks.push(s);

  const isSel = (kind: string, id: string | number) =>
    selection !== null && selection.kind === kind && ('id' in selection ? selection.id === id : selection.index === id);

  return (
    <div className="timeline">
      <div className="timeline-scroller" ref={scroller}>
        <div className="timeline-inner" style={{width: totalW + LABEL_W + 24}}>
          <div className="track track-ruler">
            <div className="track-label" />
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {ticks.map((s) => (
                <span key={s} className="tick tabular" style={{left: x(s * FPS)}}>
                  {s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`}
                </span>
              ))}
            </div>
          </div>

          <div className="track track-motion">
            <div className="track-label">Graphics</div>
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {state.graphics.map((g) => (
                <div
                  key={g.id}
                  className={`item item-motion${isSel('graphic', g.id) ? ' is-selected' : ''}`}
                  style={{left: x(g.from), width: Math.max(8, x(g.duration))}}
                  onPointerDown={(e) => startDrag(e, 'graphic', g.id, g.from, g.duration)}
                  title={`${GRAPHIC_NAMES[g.type]}: ${g.text}`}
                >
                  <span className="item-text">{g.text || GRAPHIC_NAMES[g.type]}</span>
                  <span className="item-handle" />
                </div>
              ))}
            </div>
          </div>

          <div className="track track-zoom">
            <div className="track-label">Zooms</div>
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {state.zooms.map((z) => (
                <div
                  key={z.id}
                  className={`item item-zoom${isSel('zoom', z.id) ? ' is-selected' : ''}`}
                  style={{left: x(z.from), width: Math.max(8, x(z.duration))}}
                  onPointerDown={(e) => startDrag(e, 'zoom', z.id, z.from, z.duration)}
                  title={`${ZOOM_NAMES[z.kind]} zoom ×${z.scale}`}
                >
                  <span className="item-text">
                    {ZOOM_NAMES[z.kind]} {z.scale.toFixed(2)}×
                  </span>
                  <span className="item-handle" />
                </div>
              ))}
            </div>
          </div>

          <div className="track track-video">
            <div className="track-label">Video</div>
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {layout.segments.map((seg) => (
                <Clip key={seg.id} seg={seg} x={x} selected={isSel('segment', seg.id)} onSelect={() => select({kind: 'segment', id: seg.id})} />
              ))}
              {layout.segments.slice(0, -1).map((seg, i) => {
                const next = layout.segments[i + 1];
                const at = seg.transitionOut ? next.from + seg.transitionOut.frames / 2 : next.from;
                const type = state.transitions[seg.id]?.type ?? 'cut';
                return (
                  <button
                    key={`cut-${seg.id}`}
                    className={`cut-marker${type !== 'cut' ? ' has-transition' : ''}${isSel('cut', seg.id) ? ' is-selected' : ''}`}
                    style={{left: x(at)}}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => select({kind: 'cut', id: seg.id})}
                    title={type === 'cut' ? 'Cut. Click to add a transition' : `Transition: ${type}`}
                    aria-label={`Cut ${i + 1}: ${type}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="track track-captions">
            <div className="track-label">Captions</div>
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {words.map((w) => (
                <div
                  key={w.index}
                  className={`word${isSel('word', w.index) ? ' is-selected' : ''}`}
                  style={{left: x(w.from), width: Math.max(3, x(w.to - w.from) - 1)}}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    select({kind: 'word', index: w.index});
                    seek(w.from);
                  }}
                  title={w.text}
                >
                  {x(w.to - w.from) > 26 ? w.text : ''}
                </div>
              ))}
            </div>
          </div>

          <div className="track track-audio">
            <div className="track-label">Audio</div>
            <div className="lane" onPointerDown={onLanePointerDown} style={{width: totalW}}>
              {layout.segments.map((seg) => (
                <Waveform key={seg.id} seg={seg} ppf={ppf} peaks={peaks} />
              ))}
            </div>
          </div>

          <div className="playhead" style={{left: LABEL_W + x(frame)}} aria-hidden="true" />
        </div>
      </div>
      <div className="timeline-zoom">
        <label>
          <span className="muted">Timeline zoom</span>
          <input type="range" min={1} max={12} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
      </div>
    </div>
  );
};

const Clip = ({seg, x, selected, onSelect}: {seg: PlacedSegment; x: (f: number) => number; selected: boolean; onSelect: () => void}) => (
  <div
    className={`clip${selected ? ' is-selected' : ''}`}
    style={{left: x(seg.from), width: Math.max(2, x(seg.durationInFrames) - 1)}}
    onPointerDown={(e) => {
      e.stopPropagation();
      onSelect();
    }}
    title={`Clip ${seg.index + 1}: ${(seg.end - seg.start).toFixed(1)}s from ${seg.start.toFixed(1)}s`}
  >
    {x(seg.durationInFrames) > 40 ? <span className="clip-label tabular">{(seg.end - seg.start).toFixed(1)}s</span> : null}
  </div>
);

const Waveform = React.memo(({seg, ppf, peaks}: {seg: PlacedSegment; ppf: number; peaks: number[]}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const w = Math.max(1, Math.floor(seg.durationInFrames * ppf));
  const h = 44;
  useEffect(() => {
    const c = canvas.current;
    if (!c || peaks.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.min(16000, w * dpr);
    c.height = h * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(c.width / w, dpr);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#5cd3c5';
    const secPerPx = 1 / (ppf * FPS);
    for (let px = 0; px < w; px += 2) {
      const t0 = seg.start + px * secPerPx;
      const i0 = Math.floor(t0 * 100);
      const i1 = Math.max(i0 + 1, Math.floor((t0 + 2 * secPerPx) * 100));
      let p = 0;
      for (let i = i0; i < i1 && i < peaks.length; i++) p = Math.max(p, peaks[i]);
      const bar = Math.max(1, Math.sqrt(p) * (h - 4));
      ctx.fillRect(px, (h - bar) / 2, 1.4, bar);
    }
  }, [seg.start, w, ppf, peaks]);
  return <canvas ref={canvas} className="waveform" style={{left: seg.from * ppf, width: w, height: h}} />;
});
