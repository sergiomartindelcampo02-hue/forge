import React, {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {mapCaptions, type Layout} from '../remotion/layout';
import {
  FPS,
  type CaptionFont,
  type CaptionStyle,
  type EditorProps,
  type Graphic,
  type GraphicType,
  type TransitionType,
  type ZoomKind,
} from '../remotion/types';
import {api, pollJob, type EditState, type Health, type Job, type Project, type SilenceResult} from './api';
import {Meter} from './App';
import type {Selection} from './Editor';
import {formatTime, segmentsFromRanges, uid} from './state';

export type PanelProps = {
  project: Project;
  health: Health | null;
  state: EditState;
  update: (fn: (s: EditState) => EditState, opts?: {commit?: boolean}) => void;
  settle: () => void;
  frame: number;
  duration: number;
  layout: Layout;
  seek: (f: number) => void;
  selection: Selection;
  select: (s: Selection) => void;
  props: EditorProps;
  peaks: number[];
  name: string;
};

/* ======================================================================
   Footage
   ====================================================================== */

export const FootagePanel = ({project, state, update}: PanelProps) => {
  const {width, height, duration} = project.info;
  const horizontal = width > height;
  return (
    <div className="panel-body">
      <h2>Footage</h2>
      <dl className="facts tabular">
        <div>
          <dt>Source</dt>
          <dd>
            {width}×{height}
          </dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>{formatTime(duration, true)}</dd>
        </div>
        <div>
          <dt>Output</dt>
          <dd>1080×1920</dd>
        </div>
      </dl>

      {horizontal ? (
        <>
          <Field label="Fit in the vertical frame" group>
            <Segmented
              value={state.fit}
              options={[
                {value: 'blur', label: 'Whole shot, blurred fill'},
                {value: 'cover', label: 'Crop to fill'},
              ]}
              onChange={(fit) => update((s) => ({...s, fit}))}
            />
          </Field>
          {state.fit === 'cover' ? (
            <Slider
              label="Framing"
              value={state.framingX}
              min={0}
              max={100}
              display={state.framingX < 40 ? 'Left side' : state.framingX > 60 ? 'Right side' : 'Centered'}
              onChange={(framingX) => update((s) => ({...s, framingX}), {commit: false})}
            />
          ) : null}
        </>
      ) : (
        <p className="muted">Vertical footage fills the frame as is.</p>
      )}
    </div>
  );
};

/* ======================================================================
   Silence removal
   ====================================================================== */

export const SilencePanel = ({project, state, update, peaks}: PanelProps) => {
  const [value, setValue] = useState(state.strictness ?? 50);
  const [result, setResult] = useState<SilenceResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  const run = async (strictness: number, apply: boolean) => {
    const id = ++reqId.current;
    setBusy(true);
    setError(null);
    try {
      const r = await api.silences(project.id, strictness);
      if (id !== reqId.current) return;
      setResult(r);
      if (apply) {
        update((s) => ({...s, strictness, segments: segmentsFromRanges(r.keep), transitions: {}}));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  };

  // Show the current cut on open.
  useEffect(() => {
    if (state.strictness !== null) run(state.strictness, false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Live preview while dragging (debounced), applied to the edit.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onSlide = (v: number) => {
    setValue(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => run(v, true), 180);
  };

  const disabled = state.segments.filter((s) => s.disabled).length;
  const active = state.strictness !== null;
  const keptDuration = state.segments.filter((s) => !s.disabled).reduce((a, s) => a + s.end - s.start, 0);

  return (
    <div className="panel-body">
      <h2>Cut silences</h2>
      <p className="muted">ffmpeg finds the pauses in your audio and cuts them out. Drag toward tight for faster, jump-cut pacing.</p>

      <SourceStrip peaks={peaks} duration={project.info.duration} keep={active ? (result?.keep ?? null) : null} />

      <div className="stat-row tabular" aria-live="polite">
        <span className="stat-big">{formatTime(keptDuration, true)}</span>
        <span className="muted">
          from {formatTime(project.info.duration, true)}
          {active ? `, ${Math.round((1 - keptDuration / project.info.duration) * 100)}% shorter` : ''}
        </span>
      </div>

      {active ? (
        <>
          <div className="strictness">
            <input
              type="range"
              min={0}
              max={100}
              value={value}
              aria-label="Silence removal strictness"
              aria-valuetext={`${value} of 100`}
              onChange={(e) => onSlide(Number(e.target.value))}
            />
            <div className="strictness-scale">
              <span>Gentle</span>
              <span>Tight</span>
            </div>
          </div>
          {result ? (
            <p className="explain">
              Cuts pauses longer than <strong>{result.params.minSilence}s</strong> that are quieter than{' '}
              <strong>{result.params.noiseDb} dB</strong>, keeping <strong>{result.params.padding}s</strong> around speech.{' '}
              {busy ? <span className="muted">Updating…</span> : null}
            </p>
          ) : null}
          <div className="btn-row">
            <button
              className="btn"
              onClick={() => update((s) => ({...s, strictness: null, segments: [{id: 'all', start: 0, end: project.info.duration}], transitions: {}}))}
            >
              Keep everything
            </button>
          </div>
        </>
      ) : (
        <button className="btn btn-primary btn-block" onClick={() => run(value, true)} disabled={busy}>
          {busy ? 'Finding silences…' : 'Remove silences'}
        </button>
      )}
      {disabled > 0 ? (
        <button className="btn btn-quiet" onClick={() => update((s) => ({...s, segments: s.segments.map((seg) => ({...seg, disabled: false}))}))}>
          Restore {disabled} deleted {disabled === 1 ? 'clip' : 'clips'}
        </button>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="hint">Changing this rebuilds the clips, so transitions between clips reset.</p>
    </div>
  );
};

/** Whole-source waveform with the parts being removed hatched out. */
const SourceStrip = ({peaks, duration, keep}: {peaks: number[]; duration: number; keep: {start: number; end: number}[] | null}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !peaks.length) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const per = peaks.length / w;
    for (let x = 0; x < w; x += 2) {
      let p = 0;
      for (let i = Math.floor(x * per); i < Math.floor((x + 2) * per); i++) p = Math.max(p, peaks[i] ?? 0);
      const t = (x / w) * duration;
      const kept = !keep || keep.some((r) => t >= r.start && t < r.end);
      ctx.fillStyle = kept ? '#5cd3c5' : 'rgba(155,148,168,0.35)';
      const bar = Math.max(1, Math.sqrt(p) * (h - 6));
      ctx.fillRect(x, (h - bar) / 2, 1.5, bar);
    }
  }, [peaks, duration, keep]);

  const cuts = useMemo(() => {
    if (!keep) return [];
    const out: {start: number; end: number}[] = [];
    let cursor = 0;
    for (const r of keep) {
      if (r.start > cursor) out.push({start: cursor, end: r.start});
      cursor = r.end;
    }
    if (cursor < duration) out.push({start: cursor, end: duration});
    return out;
  }, [keep, duration]);

  return (
    <div className="source-strip">
      <canvas ref={canvas} />
      {cuts.map((c) => (
        <div key={c.start} className="cut-span" style={{left: `${(c.start / duration) * 100}%`, width: `${((c.end - c.start) / duration) * 100}%`}} />
      ))}
    </div>
  );
};

/* ======================================================================
   Captions
   ====================================================================== */

const LANGUAGES: [string, string][] = [
  ['auto', 'Detect automatically'],
  ['en', 'English'],
  ['es', 'Spanish'],
  ['pt', 'Portuguese'],
  ['fr', 'French'],
  ['de', 'German'],
  ['it', 'Italian'],
  ['nl', 'Dutch'],
  ['ja', 'Japanese'],
  ['ko', 'Korean'],
  ['zh', 'Chinese'],
  ['hi', 'Hindi'],
  ['ar', 'Arabic'],
  ['ru', 'Russian'],
];

const MODEL_INFO: Record<string, string> = {
  tiny: 'fastest, rough',
  base: 'fast, good',
  small: 'balanced, recommended',
  medium: 'slow, very accurate',
  'large-v3-turbo': 'slowest, best',
  'tiny.en': 'English only, fastest',
  'base.en': 'English only, fast',
  'small.en': 'English only, balanced',
  'medium.en': 'English only, accurate',
};

const FONTS: CaptionFont[] = ['Anton', 'Archivo Black', 'Montserrat'];
const HIGHLIGHTS = ['#FFD23F', '#3DFF8B', '#FF4FA0', '#4FC3FF', '#FF7A2F'];

export const CaptionsPanel = ({project, health, state, update, selection, select, layout, seek}: PanelProps) => {
  const installed = health?.whisper.models ?? [];
  const model = state.model || (installed.includes(health?.defaultModel ?? '') ? health!.defaultModel : installed[0]) || health?.defaultModel || 'small';
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setError(null);
    try {
      const {jobId} = await api.transcribe(project.id, model, state.language);
      const done = await pollJob<{captions: EditState['captions']}>(jobId, setJob);
      if (done.status === 'done' && done.result) {
        update((s) => ({...s, captions: done.result!.captions, model}));
      } else if (done.status === 'error') {
        setError(done.error ?? 'Transcription failed.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setJob(null);
    }
  };

  const style = state.captionStyle;
  const setStyle = (patch: Partial<CaptionStyle>, commit = true) =>
    update((s) => ({...s, captionStyle: {...s.captionStyle, ...patch}}), {commit});

  const has = state.captions.length > 0;
  const whisperMissing = health && !health.whisper.installed;

  return (
    <div className="panel-body">
      <h2>Captions</h2>
      {whisperMissing ? (
        <p className="notice">
          Whisper isn't installed. Run <code>npm run setup</code> in the reelcut folder, then reload this page.
        </p>
      ) : null}

      {job ? (
        <div className="job" role="status">
          <span>{job.stage}…</span>
          <Meter value={job.progress} />
        </div>
      ) : (
        <details className="generate" open={!has}>
          <summary>{has ? 'Transcribe again' : 'Transcribe with Whisper'}</summary>
          <Field label="Language spoken">
            <select value={state.language} onChange={(e) => update((s) => ({...s, language: e.target.value}))}>
              {LANGUAGES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Accuracy">
            <select value={model} onChange={(e) => update((s) => ({...s, model: e.target.value}))}>
              {(health?.allModels ?? [model]).map((m) => (
                <option key={m} value={m}>
                  {m}: {MODEL_INFO[m] ?? ''}
                  {installed.includes(m) ? '' : ' (downloads first)'}
                </option>
              ))}
            </select>
          </Field>
          <button className="btn btn-primary btn-block" onClick={generate} disabled={!!whisperMissing}>
            {has ? 'Replace captions' : 'Generate captions'}
          </button>
          <p className="hint">Runs locally on your computer. A minute of footage takes roughly 10–60 seconds depending on the model.</p>
        </details>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      {has ? (
        <>
          <label className="check">
            <input type="checkbox" checked={style.enabled} onChange={(e) => setStyle({enabled: e.target.checked})} />
            Show captions
          </label>

          <Field label="Rhythm" group>
            <Segmented
              value={style.mode}
              options={[
                {value: 'single', label: 'One word at a time'},
                {value: 'group', label: 'Three words, highlighted'},
              ]}
              onChange={(mode) => setStyle({mode})}
            />
          </Field>

          <Field label="Typeface" group>
            <div className="font-picks">
              {FONTS.map((f) => (
                <button
                  key={f}
                  className={`font-pick${style.font === f ? ' is-active' : ''}`}
                  style={{fontFamily: f === 'Montserrat' ? 'Montserrat' : `"${f}"`, fontWeight: f === 'Montserrat' ? 900 : 400}}
                  onClick={() => setStyle({font: f})}
                  aria-pressed={style.font === f}
                  aria-label={f}
                >
                  Bold
                </button>
              ))}
            </div>
          </Field>

          <Field label={style.mode === 'single' ? 'Word color' : 'Spoken word color'} group>
            <div className="swatches">
              {HIGHLIGHTS.map((c) => (
                <button
                  key={c}
                  className={`swatch${(style.mode === 'single' ? style.color : style.highlight) === c ? ' is-active' : ''}`}
                  style={{background: c}}
                  aria-label={`Color ${c}`}
                  onClick={() => setStyle(style.mode === 'single' ? {color: c} : {highlight: c})}
                />
              ))}
              <button
                className={`swatch swatch-white${(style.mode === 'single' ? style.color : style.highlight) === '#FFFFFF' ? ' is-active' : ''}`}
                aria-label="White"
                onClick={() => setStyle(style.mode === 'single' ? {color: '#FFFFFF'} : {highlight: '#FFFFFF'})}
              />
              <input
                type="color"
                aria-label="Custom color"
                value={style.mode === 'single' ? style.color : style.highlight}
                onChange={(e) => setStyle(style.mode === 'single' ? {color: e.target.value.toUpperCase()} : {highlight: e.target.value.toUpperCase()})}
              />
            </div>
          </Field>

          <Slider label="Size" value={style.size} min={70} max={220} display={`${style.size}px`} onChange={(size) => setStyle({size}, false)} />
          <Slider
            label="Height on screen"
            value={style.y}
            min={15}
            max={85}
            display={style.y < 35 ? 'Top' : style.y > 70 ? 'Low' : 'Middle'}
            onChange={(y) => setStyle({y}, false)}
          />
          <Slider label="Outline" value={style.stroke} min={0} max={30} display={`${style.stroke}px`} onChange={(stroke) => setStyle({stroke}, false)} />
          <label className="check">
            <input type="checkbox" checked={style.uppercase} onChange={(e) => setStyle({uppercase: e.target.checked})} />
            Capital letters
          </label>

          <Transcript state={state} update={update} selection={selection} select={select} layout={layout} seek={seek} />
        </>
      ) : null}
    </div>
  );
};

const Transcript = ({state, update, selection, select, layout, seek}: Pick<PanelProps, 'state' | 'update' | 'selection' | 'select' | 'layout' | 'seek'>) => {
  const words = useMemo(() => mapCaptions(layout, state.captions), [layout, state.captions]);
  const shown = new Set(words.map((w) => w.index));
  const outFrame = new Map(words.map((w) => [w.index, w.from]));
  const selected = selection?.kind === 'word' ? selection.index : null;
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (selected !== null) setDraft(state.captions[selected]?.text.trim() ?? '');
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveWord = () => {
    if (selected === null) return;
    const text = draft.trim();
    update((s) => ({
      ...s,
      captions: text
        ? s.captions.map((c, i) => (i === selected ? {...c, text: (i === 0 ? '' : ' ') + text} : c))
        : s.captions.filter((_, i) => i !== selected),
    }));
  };

  return (
    <div className="transcript">
      <h3>Transcript</h3>
      {selected !== null && state.captions[selected] ? (
        <form
          className="word-edit"
          onSubmit={(e) => {
            e.preventDefault();
            saveWord();
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Edit word" autoFocus />
          <button className="btn" type="submit">
            Save word
          </button>
        </form>
      ) : (
        <p className="hint">Click a word to jump to it and fix its spelling. Greyed words fall in removed silences.</p>
      )}
      <p className="transcript-text">
        {state.captions.map((c, i) => (
          <React.Fragment key={i}>
            <button
              className={`tw${shown.has(i) ? '' : ' is-cut'}${selected === i ? ' is-selected' : ''}`}
              onClick={() => {
                select({kind: 'word', index: i});
                const f = outFrame.get(i);
                if (f !== undefined) seek(f);
              }}
            >
              {c.text.trim()}
            </button>{' '}
          </React.Fragment>
        ))}
      </p>
    </div>
  );
};

/* ======================================================================
   Motion
   ====================================================================== */

const TRANSITIONS: {value: TransitionType; label: string}[] = [
  {value: 'cut', label: 'Hard cut'},
  {value: 'fade', label: 'Crossfade'},
  {value: 'slide-up', label: 'Slide up'},
  {value: 'wipe', label: 'Wipe'},
  {value: 'zoom-blur', label: 'Zoom blur'},
  {value: 'flash', label: 'White flash'},
];

const GRAPHICS: {type: GraphicType; label: string; desc: string}[] = [
  {type: 'hook', label: 'Hook headline', desc: 'Boxed title at the top for the first seconds'},
  {type: 'keyword', label: 'Keyword', desc: 'One huge word with a highlighter swipe'},
  {type: 'lower-third', label: 'Name tag', desc: 'Your name and handle slide in'},
  {type: 'cta', label: 'Follow prompt', desc: 'Bouncing call to action for the ending'},
];

export const MotionPanel = ({state, update, frame, duration, selection, select, layout, addZoomAtPlayhead}: PanelProps & {addZoomAtPlayhead: () => void}) => {
  const words = useMemo(() => mapCaptions(layout, state.captions), [layout, state.captions]);

  const addGraphic = (type: GraphicType) => {
    const id = uid('gfx');
    const wordHere = words.find((w) => frame >= w.from && frame < w.to + 6)?.text.replace(/[^\p{L}\p{N}'’-]/gu, '');
    const defaults: Record<GraphicType, Omit<Graphic, 'id' | 'type'>> = {
      hook: {
        from: 0,
        duration: Math.min(90, duration),
        text: words.slice(0, 6).map((w) => w.text).join(' ') || 'Your hook goes here',
      },
      keyword: {from: frame, duration: Math.min(36, duration - frame), text: wordHere || 'Key point'},
      'lower-third': {from: frame, duration: Math.min(105, duration - frame), text: 'Your name', subtext: '@yourhandle'},
      cta: {from: Math.max(0, duration - 75), duration: Math.min(75, duration), text: 'Follow for more', subtext: 'New videos every week'},
    };
    update((s) => ({...s, graphics: [...s.graphics, {id, type, ...defaults[type]}]}));
    select({kind: 'graphic', id});
  };

  const autoPunch = () => {
    update((s) => ({
      ...s,
      zooms: layout.segments
        .filter((_, i) => i % 2 === 1)
        .map((seg) => ({id: uid('zoom'), from: seg.from, duration: seg.durationInFrames, scale: 1.18, kind: 'punch' as ZoomKind})),
    }));
  };

  const applyAll = (type: TransitionType) => {
    update((s) => ({
      ...s,
      transitions: Object.fromEntries(
        type === 'cut' ? [] : layout.segments.slice(0, -1).map((seg) => [seg.id, {type, frames: type === 'flash' ? 8 : 10}]),
      ),
    }));
  };

  const allType = useMemo(() => {
    const types = new Set(layout.segments.slice(0, -1).map((s) => state.transitions[s.id]?.type ?? 'cut'));
    return types.size === 1 ? [...types][0] : 'mixed';
  }, [layout, state.transitions]);

  return (
    <div className="panel-body">
      <h2>Motion</h2>
      <Inspector state={state} update={update} selection={selection} select={select} duration={duration} />

      <section className="group">
        <h3>Zooms</h3>
        <div className="btn-row">
          <button className="btn" onClick={addZoomAtPlayhead}>
            Zoom at playhead
          </button>
          <button className="btn" onClick={autoPunch} disabled={layout.segments.length < 2}>
            Punch in on every other clip
          </button>
        </div>
        {state.zooms.length > 0 ? (
          <button className="btn btn-quiet" onClick={() => update((s) => ({...s, zooms: []}))}>
            Remove all {state.zooms.length} zooms
          </button>
        ) : null}
      </section>

      <section className="group">
        <h3>Transitions between clips</h3>
        {layout.segments.length < 2 ? (
          <p className="hint">Cut silences or split the video first, then pick how clips change.</p>
        ) : (
          <>
            <Field label={`All ${layout.segments.length - 1} cuts`}>
              <select value={allType} onChange={(e) => applyAll(e.target.value as TransitionType)}>
                {allType === 'mixed' ? <option value="mixed">Mixed</option> : null}
                {TRANSITIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <p className="hint">Or click a diamond between two clips on the timeline to set just that cut.</p>
          </>
        )}
      </section>

      <section className="group">
        <h3>Graphics</h3>
        <div className="gfx-grid">
          {GRAPHICS.map((g) => (
            <button key={g.type} className="gfx-add" onClick={() => addGraphic(g.type)}>
              <span className="gfx-name">{g.label}</span>
              <span className="gfx-desc">{g.desc}</span>
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={state.progressBar} onChange={(e) => update((s) => ({...s, progressBar: e.target.checked}))} />
          Progress bar along the top
        </label>
      </section>
    </div>
  );
};

const Inspector = ({state, update, selection, select, duration}: Pick<PanelProps, 'state' | 'update' | 'selection' | 'select' | 'duration'>) => {
  if (!selection) return null;

  if (selection.kind === 'cut') {
    const t = state.transitions[selection.id] ?? {type: 'cut' as TransitionType, frames: 10};
    const set = (patch: Partial<typeof t>) =>
      update((s) => {
        const next = {...t, ...patch};
        const transitions = {...s.transitions};
        if (next.type === 'cut') delete transitions[selection.id];
        else transitions[selection.id] = next;
        return {...s, transitions};
      });
    return (
      <section className="inspector" aria-label="Selected cut">
        <header>
          <h3>This cut</h3>
          <button className="btn btn-quiet" onClick={() => select(null)}>
            Done
          </button>
        </header>
        <div className="chips">
          {TRANSITIONS.map((tr) => (
            <button key={tr.value} className={`chip${t.type === tr.value ? ' is-active' : ''}`} onClick={() => set({type: tr.value})} aria-pressed={t.type === tr.value}>
              {tr.label}
            </button>
          ))}
        </div>
        {t.type !== 'cut' ? (
          <Slider label="Length" value={t.frames} min={4} max={30} display={`${(t.frames / FPS).toFixed(2)}s`} onChange={(frames) => set({frames})} />
        ) : null}
      </section>
    );
  }

  if (selection.kind === 'zoom') {
    const z = state.zooms.find((x) => x.id === selection.id);
    if (!z) return null;
    const set = (patch: Partial<typeof z>, commit = true) => update((s) => ({...s, zooms: s.zooms.map((x) => (x.id === z.id ? {...x, ...patch} : x))}), {commit});
    return (
      <section className="inspector" aria-label="Selected zoom">
        <header>
          <h3>Zoom</h3>
          <button className="btn btn-quiet" onClick={() => select(null)}>
            Done
          </button>
        </header>
        <Segmented
          value={z.kind}
          options={[
            {value: 'smooth', label: 'Smooth'},
            {value: 'punch', label: 'Punch'},
            {value: 'push', label: 'Slow push'},
          ]}
          onChange={(kind) => set({kind})}
        />
        <Slider label="Amount" value={Math.round(z.scale * 100)} min={105} max={180} display={`${z.scale.toFixed(2)}×`} onChange={(v) => set({scale: v / 100}, false)} />
        <Slider label="Length" value={z.duration} min={6} max={Math.max(6, duration - z.from)} display={`${(z.duration / FPS).toFixed(1)}s`} onChange={(v) => set({duration: v}, false)} />
        <button className="btn btn-quiet" onClick={() => (update((s) => ({...s, zooms: s.zooms.filter((x) => x.id !== z.id)})), select(null))}>
          Delete zoom
        </button>
      </section>
    );
  }

  if (selection.kind === 'graphic') {
    const g = state.graphics.find((x) => x.id === selection.id);
    if (!g) return null;
    const set = (patch: Partial<Graphic>, commit = true) =>
      update((s) => ({...s, graphics: s.graphics.map((x) => (x.id === g.id ? {...x, ...patch} : x))}), {commit});
    const name = GRAPHICS.find((x) => x.type === g.type)?.label ?? 'Graphic';
    return (
      <section className="inspector" aria-label={`Selected ${name}`}>
        <header>
          <h3>{name}</h3>
          <button className="btn btn-quiet" onClick={() => select(null)}>
            Done
          </button>
        </header>
        <Field label="Text">
          <input value={g.text} onChange={(e) => set({text: e.target.value}, false)} />
        </Field>
        {g.type === 'lower-third' || g.type === 'cta' ? (
          <Field label="Second line">
            <input value={g.subtext ?? ''} onChange={(e) => set({subtext: e.target.value}, false)} />
          </Field>
        ) : null}
        <Slider label="On screen for" value={g.duration} min={10} max={Math.max(10, duration - g.from)} display={`${(g.duration / FPS).toFixed(1)}s`} onChange={(v) => set({duration: v}, false)} />
        <button className="btn btn-quiet" onClick={() => (update((s) => ({...s, graphics: s.graphics.filter((x) => x.id !== g.id)})), select(null))}>
          Delete {name.toLowerCase()}
        </button>
      </section>
    );
  }
  return null;
};

/* ======================================================================
   Export
   ====================================================================== */

export const ExportPanel = ({project, props, duration, name}: PanelProps) => {
  const [quality, setQuality] = useState<'high' | 'standard' | 'small'>('high');
  const [job, setJob] = useState<Job<{url: string; file: string; size: number}> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    try {
      const {jobId} = await api.render(project.id, props, quality);
      const done = await pollJob<{url: string; file: string; size: number}>(jobId, setJob);
      if (done.status === 'error') setError(done.error ?? 'Export failed.');
    } catch (e) {
      setError((e as Error).message);
      setJob(null);
    }
  };

  const running = job?.status === 'running';
  const result = job?.status === 'done' ? job.result : null;

  return (
    <div className="panel-body">
      <h2>Export</h2>
      <dl className="facts tabular">
        <div>
          <dt>Size</dt>
          <dd>1080×1920</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>{formatTime(duration / FPS, true)}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>MP4, 30 fps</dd>
        </div>
      </dl>
      <p className="muted">Ready for Instagram Reels, TikTok and YouTube Shorts.</p>

      <Field label="Quality" group>
        <Segmented
          value={quality}
          options={[
            {value: 'high', label: 'Best'},
            {value: 'standard', label: 'Balanced'},
            {value: 'small', label: 'Small file'},
          ]}
          onChange={setQuality}
        />
      </Field>

      {running ? (
        <div className="job" role="status">
          <span>
            {job!.stage}… {Math.round(job!.progress * 100)}%
          </span>
          <Meter value={job!.progress} />
          <button className="btn btn-quiet" onClick={() => api.cancelJob(job!.id).then(() => setJob(null))}>
            Cancel export
          </button>
        </div>
      ) : (
        <button className="btn btn-primary btn-block" onClick={start} disabled={props.segments.every((s) => s.disabled)}>
          Export video
        </button>
      )}

      {result ? (
        <div className="export-done" role="status">
          <strong>Exported {name}</strong>
          <span className="muted tabular">{(result.size / 1024 / 1024).toFixed(1)} MB, saved in reelcut/data/exports</span>
          <a className="btn btn-primary btn-block" href={result.url} download={result.file}>
            Download MP4
          </a>
        </div>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="hint">The first export takes a little longer while the renderer warms up.</p>
    </div>
  );
};

/* ======================================================================
   Small controls
   ====================================================================== */

/** A labelled control. Groups of buttons get role="group" instead of a <label>, so the label doesn't leak into each button's name. */
const Field = ({label, children, group = false}: {label: string; children: React.ReactNode; group?: boolean}) =>
  group ? (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  ) : (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );

/** Lets sliders turn a drag into a single undo step when released. */
export const SettleContext = createContext<() => void>(() => undefined);

const Slider = ({
  label,
  value,
  min,
  max,
  display,
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  display: string;
  onChange: (v: number) => void;
  onCommit?: () => void;
}) => {
  const settle = useContext(SettleContext);
  return (
  <label className="field slider">
    <span className="field-label">
      {label} <span className="field-value tabular">{display}</span>
    </span>
    <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={() => (settle(), onCommit?.())} onKeyUp={settle} />
  </label>
  );
};

function Segmented<T extends string>({value, options, onChange}: {value: T; options: {value: T; label: string}[]; onChange: (v: T) => void}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'is-active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
