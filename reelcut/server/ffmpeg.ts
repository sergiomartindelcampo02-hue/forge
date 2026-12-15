import {spawn} from 'node:child_process';
import {FFMPEG, FFPROBE} from './config';

export type RunResult = {stdout: Buffer; stderr: string};

export const run = (bin: string, args: string[], onStderr?: (chunk: string) => void): Promise<RunResult> =>
  new Promise((resolve, reject) => {
    const p = spawn(bin, args, {stdio: ['ignore', 'pipe', 'pipe']});
    const out: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (d: Buffer) => out.push(d));
    p.stderr.on('data', (d: Buffer) => {
      const s = d.toString();
      err += s;
      if (err.length > 200_000) err = err.slice(-100_000);
      onStderr?.(s);
    });
    p.on('error', (e) => reject(new Error(`Could not start ${bin}: ${e.message}. Is ffmpeg installed and on your PATH?`)));
    p.on('close', (code) => {
      if (code === 0) resolve({stdout: Buffer.concat(out), stderr: err});
      else reject(new Error(`${bin} exited with code ${code}: ${err.split('\n').slice(-6).join('\n')}`));
    });
  });

export type MediaInfo = {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
};

export const probe = async (file: string): Promise<MediaInfo> => {
  const {stdout} = await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]);
  const json = JSON.parse(stdout.toString());
  const video = json.streams.find((s: any) => s.codec_type === 'video');
  if (!video) throw new Error('This file has no video stream.');
  const [n, d] = String(video.avg_frame_rate ?? '30/1').split('/').map(Number);
  // Phone footage often carries a rotation; report the displayed size.
  const rotation = Math.abs(Number(video.side_data_list?.find((x: any) => x.rotation !== undefined)?.rotation ?? video.tags?.rotate ?? 0));
  const swap = rotation === 90 || rotation === 270;
  return {
    duration: Number(json.format.duration ?? video.duration ?? 0),
    width: swap ? video.height : video.width,
    height: swap ? video.width : video.height,
    fps: d ? n / d : 30,
    hasAudio: json.streams.some((s: any) => s.codec_type === 'audio'),
  };
};

/**
 * Converts any upload into an edit-friendly H.264/AAC MP4 at 30 fps with a keyframe every second,
 * so the browser preview and the Remotion renderer can seek it quickly.
 */
export const normalize = async (input: string, output: string, duration: number, hasAudio: boolean, onProgress: (p: number) => void) => {
  const args = ['-y', '-i', input];
  if (!hasAudio) args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest');
  args.push(
    '-map', '0:v:0',
    '-map', hasAudio ? '0:a:0' : '1:a:0',
    '-vf', "fps=30,scale='min(1920,iw)':-2:flags=lanczos,format=yuv420p",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-g', '30', '-keyint_min', '30', '-sc_threshold', '0',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    output,
  );
  await run(FFMPEG, args, (s) => {
    const m = /time=(\d+):(\d+):(\d+\.\d+)/.exec(s);
    if (m && duration > 0) {
      const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      onProgress(Math.min(0.99, t / duration));
    }
  });
};

/**
 * Pre-blurred 9:16 background for horizontal footage ("whole shot, blurred fill").
 * Blurring once here is ~5x faster than blurring every frame in the renderer.
 */
export const makeBlurBackground = (input: string, output: string) =>
  run(FFMPEG, [
    '-y', '-i', input, '-an',
    '-vf', 'scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=18:2,eq=saturation=1.2,colorlevels=romax=0.58:gomax=0.58:bomax=0.58,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-g', '30', '-keyint_min', '30', '-sc_threshold', '0',
    '-movflags', '+faststart', output,
  ]);

/** 16 kHz mono WAV: what whisper.cpp wants, and cheap to scan for silences. */
export const extractWav = (input: string, output: string) =>
  run(FFMPEG, ['-y', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output]);

/** Peak amplitude per 10 ms, normalised 0..1, for drawing the waveform. */
export const computePeaks = async (wav: string): Promise<number[]> => {
  const {stdout} = await run(FFMPEG, ['-i', wav, '-f', 's16le', '-ac', '1', '-ar', '8000', '-']);
  const samples = new Int16Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 2));
  const win = 80; // 10 ms at 8 kHz
  const peaks: number[] = [];
  let max = 1;
  for (let i = 0; i < samples.length; i += win) {
    let p = 0;
    for (let j = i; j < Math.min(i + win, samples.length); j++) p = Math.max(p, Math.abs(samples[j]));
    peaks.push(p);
    max = Math.max(max, p);
  }
  return peaks.map((p) => Math.round((p / max) * 1000) / 1000);
};

export type SilenceSettings = {
  /** 0 = gentle (only long, very quiet pauses), 100 = aggressive (tight jump cuts). */
  strictness: number;
};

export const strictnessToParams = (strictness: number) => {
  const s = Math.max(0, Math.min(100, strictness)) / 100;
  return {
    // Louder threshold = more of the audio counts as silence.
    noiseDb: Math.round(-50 + s * 25),
    // Shorter minimum = shorter pauses get removed.
    minSilence: Math.round((1.2 - s * 0.95) * 100) / 100,
    // Breathing room kept on each side of speech.
    padding: Math.round((0.25 - s * 0.17) * 100) / 100,
  };
};

export type Range = {start: number; end: number};

export const detectSilences = async (wav: string, noiseDb: number, minSilence: number): Promise<Range[]> => {
  const {stderr} = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', wav, '-af', `silencedetect=noise=${noiseDb}dB:d=${minSilence}`, '-f', 'null', '-']);
  const silences: Range[] = [];
  let start: number | null = null;
  for (const line of stderr.split('\n')) {
    const s = /silence_start: (-?[\d.]+)/.exec(line);
    if (s) start = Math.max(0, Number(s[1]));
    const e = /silence_end: ([\d.]+)/.exec(line);
    if (e && start !== null) {
      silences.push({start, end: Number(e[1])});
      start = null;
    }
  }
  if (start !== null) silences.push({start, end: Number.POSITIVE_INFINITY});
  return silences;
};

/** Turns silences into the ranges to keep, with padding around speech. */
export const keepRanges = (silences: Range[], duration: number, padding: number): Range[] => {
  const keep: Range[] = [];
  let cursor = 0;
  for (const s of silences) {
    const end = Math.min(duration, s.start + padding);
    if (end - cursor > 0.12) keep.push({start: cursor, end});
    cursor = Math.max(cursor, Math.min(duration, s.end) - padding);
  }
  if (duration - cursor > 0.12) keep.push({start: cursor, end: duration});
  // Merge ranges whose padding overlaps.
  const merged: Range[] = [];
  for (const r of keep) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 0.05) last.end = Math.max(last.end, r.end);
    else merged.push({...r});
  }
  return merged.map((r) => ({start: round3(r.start), end: round3(r.end)}));
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;
