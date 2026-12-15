import {Player, type PlayerRef} from '@remotion/player';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {layoutSegments, outputFrameToSource} from '../remotion/layout';
import {Reel} from '../remotion/Reel';
import {FPS, HEIGHT, WIDTH, type EditorProps} from '../remotion/types';
import {api, type Health, type Project} from './api';
import {Wordmark} from './App';
import {CaptionsPanel, ExportPanel, FootagePanel, MotionPanel, SettleContext, SilencePanel} from './panels';
import {formatTime, initialEdit, uid, useEditHistory} from './state';
import {Timeline} from './Timeline';

export type Selection =
  | {kind: 'segment'; id: string}
  | {kind: 'zoom'; id: string}
  | {kind: 'graphic'; id: string}
  | {kind: 'word'; index: number}
  | {kind: 'cut'; id: string}
  | null;

export type Step = 'footage' | 'silence' | 'captions' | 'motion' | 'export';

const STEPS: {id: Step; label: string; hint: string}[] = [
  {id: 'footage', label: 'Footage', hint: 'Framing for 9:16'},
  {id: 'silence', label: 'Cut silences', hint: 'Remove dead air'},
  {id: 'captions', label: 'Captions', hint: 'Word by word'},
  {id: 'motion', label: 'Motion', hint: 'Zooms, transitions, graphics'},
  {id: 'export', label: 'Export', hint: '1080×1920 MP4'},
];

export const Editor = ({project, health, onClose}: {project: Project; health: Health | null; onClose: () => void}) => {
  const history = useEditHistory(initialEdit(project));
  const {state, update, undo, redo} = history;
  const [name, setName] = useState(project.name);
  const [step, setStep] = useState<Step>(state.strictness === null ? 'silence' : 'captions');
  const [selection, setSelection] = useState<Selection>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [safeZones, setSafeZones] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const player = useRef<PlayerRef>(null);

  useEffect(() => {
    api.peaks(project.id).then(setPeaks).catch(() => setPeaks([]));
  }, [project.id]);

  /* ---------- Autosave ---------- */
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    setSaveState('saving');
    const t = setTimeout(() => {
      api
        .save(project.id, state, name)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    }, 600);
    return () => clearTimeout(t);
  }, [state, name, project.id]);

  /* ---------- Composition props ---------- */
  const props: EditorProps = useMemo(
    () => ({
      src: `/media/${project.id}/work.mp4`,
      blurSrc: project.info.width > project.info.height ? `/media/${project.id}/bg.mp4` : undefined,
      sourceWidth: project.info.width,
      sourceHeight: project.info.height,
      segments: state.segments,
      transitions: state.transitions,
      captions: state.captions,
      captionStyle: state.captionStyle,
      zooms: state.zooms,
      graphics: state.graphics,
      progressBar: state.progressBar,
      fit: state.fit,
      framingX: state.framingX,
    }),
    [project, state],
  );
  const layout = useMemo(() => layoutSegments(state.segments, state.transitions), [state.segments, state.transitions]);
  const duration = Math.max(1, layout.durationInFrames);

  /* ---------- Player sync ---------- */
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const onFrame = (e: {detail: {frame: number}}) => setFrame(e.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', onPause);
    return () => {
      p.removeEventListener('frameupdate', onFrame);
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
      p.removeEventListener('ended', onPause);
    };
  }, []);

  const seek = useCallback(
    (f: number) => {
      const clamped = Math.max(0, Math.min(duration - 1, Math.round(f)));
      player.current?.seekTo(clamped);
      setFrame(clamped);
    },
    [duration],
  );
  const toggle = useCallback(() => player.current?.toggle(), []);

  /* ---------- Edit commands ---------- */
  const splitAtPlayhead = useCallback(() => {
    const t = outputFrameToSource(layout, frame);
    if (t === null) return;
    update((s) => ({
      ...s,
      segments: s.segments.flatMap((seg) =>
        !seg.disabled && t > seg.start + 0.1 && t < seg.end - 0.1
          ? [
              {...seg, end: t},
              {id: `seg-${Math.round(t * 1000)}`, start: t, end: seg.end},
            ]
          : [seg],
      ),
    }));
  }, [layout, frame, update]);

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'segment') {
      update((s) => ({...s, segments: s.segments.map((seg) => (seg.id === selection.id ? {...seg, disabled: true} : seg))}));
    } else if (selection.kind === 'zoom') {
      update((s) => ({...s, zooms: s.zooms.filter((z) => z.id !== selection.id)}));
    } else if (selection.kind === 'graphic') {
      update((s) => ({...s, graphics: s.graphics.filter((g) => g.id !== selection.id)}));
    } else if (selection.kind === 'word') {
      update((s) => ({...s, captions: s.captions.filter((_, i) => i !== selection.index)}));
    } else if (selection.kind === 'cut') {
      update((s) => {
        const transitions = {...s.transitions};
        delete transitions[selection.id];
        return {...s, transitions};
      });
    }
    setSelection(null);
  }, [selection, update]);

  const addZoomAtPlayhead = useCallback(() => {
    const id = uid('zoom');
    update((s) => ({...s, zooms: [...s.zooms, {id, from: frame, duration: Math.min(45, duration - frame), scale: 1.25, kind: 'smooth'}]}));
    setSelection({kind: 'zoom', id});
  }, [frame, duration, update]);

  /* ---------- Keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 's' && !mod) {
        splitAtPlayhead();
      } else if (e.key === 'z' && !mod) {
        addZoomAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === 'ArrowLeft') {
        seek(frame - (e.shiftKey ? FPS : 1));
      } else if (e.key === 'ArrowRight') {
        seek(frame + (e.shiftKey ? FPS : 1));
      } else if (e.key === 'Escape') {
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, undo, redo, splitAtPlayhead, addZoomAtPlayhead, deleteSelection, seek, frame]);

  const select = useCallback((sel: Selection) => {
    setSelection(sel);
    if (sel?.kind === 'zoom' || sel?.kind === 'graphic' || sel?.kind === 'cut') setStep('motion');
    if (sel?.kind === 'word') setStep('captions');
  }, []);

  const panelProps = {project, health, state, update, settle: history.settle, frame, duration, layout, seek, selection, select, props, peaks, name};

  return (
    <div className="editor">
      <header className="topbar">
        <button className="btn btn-quiet topbar-home" onClick={onClose} aria-label="Back to all projects">
          <Wordmark />
        </button>
        <input className="project-name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Project name" />
        <span className={`save-state save-${saveState}`} role="status">
          {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Not saved: is the server running?'}
        </span>
        <div className="topbar-actions">
          <button className="btn btn-quiet" onClick={undo} disabled={!history.canUndo} title="Undo (Ctrl/Cmd+Z)">
            Undo
          </button>
          <button className="btn btn-quiet" onClick={redo} disabled={!history.canRedo} title="Redo (Shift+Ctrl/Cmd+Z)">
            Redo
          </button>
          <button className="btn btn-primary" onClick={() => setStep('export')}>
            Export
          </button>
        </div>
      </header>

      <section className="stage" aria-label="Preview">
        <div className="player-frame">
          <Player
            ref={player}
            component={Reel}
            inputProps={props}
            durationInFrames={duration}
            compositionWidth={WIDTH}
            compositionHeight={HEIGHT}
            fps={FPS}
            style={{width: '100%', height: '100%'}}
            clickToPlay
            doubleClickToFullscreen
            spaceKeyToPlayOrPause={false}
            acknowledgeRemotionLicense
          />
          {safeZones ? <SafeZones /> : null}
        </div>
        <div className="stage-tools">
          <label className="check">
            <input type="checkbox" checked={safeZones} onChange={(e) => setSafeZones(e.target.checked)} />
            Show app overlays
          </label>
        </div>
      </section>

      <aside className="sidebar">
        <nav className="steps" aria-label="Editing steps">
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.id}>
                <button className={`step${step === s.id ? ' is-active' : ''}`} onClick={() => setStep(s.id)} aria-current={step === s.id ? 'step' : undefined}>
                  <span className="step-num">{i + 1}</span>
                  <span className="step-text">
                    <span className="step-label">{s.label}</span>
                    <span className="step-hint">{s.hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <SettleContext.Provider value={history.settle}>
        <div className="panel">
          {step === 'footage' ? <FootagePanel {...panelProps} /> : null}
          {step === 'silence' ? <SilencePanel {...panelProps} /> : null}
          {step === 'captions' ? <CaptionsPanel {...panelProps} /> : null}
          {step === 'motion' ? <MotionPanel {...panelProps} addZoomAtPlayhead={addZoomAtPlayhead} /> : null}
          {step === 'export' ? <ExportPanel {...panelProps} /> : null}
        </div>
        </SettleContext.Provider>
      </aside>

      <section className="timeline-wrap" aria-label="Timeline">
        <div className="transport">
          <button className="btn btn-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <span className="timecode tabular">
            {formatTime(frame / FPS, true)} <span className="muted">/ {formatTime(duration / FPS, true)}</span>
          </span>
          <div className="transport-tools">
            <button className="btn btn-quiet" onClick={splitAtPlayhead} title="Split clip at playhead (S)">
              Split
            </button>
            <button className="btn btn-quiet" onClick={addZoomAtPlayhead} title="Add zoom at playhead (Z)">
              Add zoom
            </button>
            <button className="btn btn-quiet" onClick={deleteSelection} disabled={!selection} title="Delete selected (Delete)">
              Delete
            </button>
          </div>
        </div>
        <Timeline
          state={state}
          update={update}
          settle={history.settle}
          layout={layout}
          duration={duration}
          frame={frame}
          seek={seek}
          peaks={peaks}
          selection={selection}
          select={select}
        />
      </section>
    </div>
  );
};

/** Approximate areas covered by TikTok / Reels / Shorts buttons and captions. */
const SafeZones = () => (
  <div className="safe-zones" aria-hidden="true">
    <div className="safe-top" />
    <div className="safe-right" />
    <div className="safe-bottom" />
  </div>
);

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
  </svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z" fill="currentColor" />
  </svg>
);
