import {useCallback, useRef, useState} from 'react';
import {defaultCaptionStyle, type Segment} from '../remotion/types';
import type {EditState, Project} from './api';

export const initialEdit = (project: Project): EditState => ({
  segments: project.edit.segments ?? [{id: 'all', start: 0, end: project.info.duration}],
  transitions: project.edit.transitions ?? {},
  captions: project.edit.captions ?? [],
  captionStyle: {...defaultCaptionStyle, ...project.edit.captionStyle},
  zooms: project.edit.zooms ?? [],
  graphics: project.edit.graphics ?? [],
  progressBar: project.edit.progressBar ?? false,
  fit: project.edit.fit ?? 'blur',
  framingX: project.edit.framingX ?? 50,
  strictness: project.edit.strictness ?? null,
  model: project.edit.model ?? '',
  language: project.edit.language ?? 'auto',
});

const LIMIT = 100;

/**
 * Edit state with undo/redo. `commit: false` updates without creating an undo step (e.g. while dragging);
 * `settle()` turns those into one step. History lives in refs and is changed outside React state updaters,
 * which StrictMode may run twice.
 */
export const useEditHistory = (initial: EditState) => {
  const [state, setState] = useState(initial);
  const current = useRef(initial);
  const past = useRef<EditState[]>([]);
  const future = useRef<EditState[]>([]);
  const pending = useRef<EditState | null>(null);

  const set = (next: EditState) => {
    current.current = next;
    setState(next);
  };

  const update = useCallback((fn: (s: EditState) => EditState, opts: {commit?: boolean} = {}) => {
    const prev = current.current;
    const next = fn(prev);
    if (next === prev) return;
    if (opts.commit === false) {
      if (!pending.current) pending.current = prev;
    } else {
      past.current.push(pending.current ?? prev);
      pending.current = null;
      if (past.current.length > LIMIT) past.current.shift();
      future.current = [];
    }
    set(next);
  }, []);

  const settle = useCallback(() => {
    if (pending.current) {
      past.current.push(pending.current);
      pending.current = null;
      future.current = [];
      setState({...current.current});
      current.current = {...current.current};
    }
  }, []);

  const undo = useCallback(() => {
    if (pending.current) {
      past.current.push(pending.current);
      pending.current = null;
    }
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(current.current);
    set(prev);
  }, []);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(current.current);
    set(next);
  }, []);

  return {
    state,
    update,
    settle,
    undo,
    redo,
    canUndo: past.current.length > 0 || pending.current !== null,
    canRedo: future.current.length > 0,
  };
};

export const segmentsFromRanges = (ranges: {start: number; end: number}[]): Segment[] =>
  ranges.map((r) => ({id: `seg-${Math.round(r.start * 1000)}`, start: r.start, end: r.end}));

export const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

export const formatTime = (seconds: number, withFrames = false) => {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return withFrames ? `${m}:${rest.toFixed(1).padStart(4, '0')}` : `${m}:${Math.floor(rest).toString().padStart(2, '0')}`;
};
