import {randomUUID} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import type {Language, WhisperModel} from '@remotion/install-whisper-cpp';
import express from 'express';
import multer from 'multer';
import type {EditorProps} from '../src/remotion/types';
import {DATA_DIR, DEFAULT_MODEL, EXPORTS_DIR, FFMPEG, PORT, PROJECTS_DIR, ROOT} from './config';
import {computePeaks, detectSilences, extractWav, keepRanges, makeBlurBackground, normalize, probe, run, strictnessToParams, type MediaInfo} from './ffmpeg';
import {getJob, publicJob, startJob} from './jobs';
import {getBundle, renderReel, type Quality} from './render';
import {ensureModel, transcribeWav, WHISPER_MODELS, whisperStatus} from './whisper';

// A failing background task (e.g. the renderer's browser download) must fail its job, not take the server down.
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));
process.on('uncaughtException', (e) => console.error('[uncaught]', e));

mkdirSync(PROJECTS_DIR, {recursive: true});
mkdirSync(EXPORTS_DIR, {recursive: true});

type Project = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  info: MediaInfo;
  ready: boolean;
  /** Editor state saved by the browser (everything except the media URL). */
  edit: Partial<EditorProps> & {strictness?: number; language?: string; model?: string};
};

const projectDir = (id: string) => {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new HttpError(400, 'Invalid project id.');
  return path.join(PROJECTS_DIR, id);
};
const projectFile = (id: string) => path.join(projectDir(id), 'project.json');

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const loadProject = (id: string): Project => {
  const file = projectFile(id);
  if (!existsSync(file)) throw new HttpError(404, 'Project not found. It may have been deleted.');
  return JSON.parse(readFileSync(file, 'utf8'));
};
const saveProject = (p: Project) => {
  p.updatedAt = Date.now();
  writeFileSync(projectFile(p.id), JSON.stringify(p));
};

const app = express();
app.use(express.json({limit: '20mb'}));

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const id = randomUUID();
      (req as any).projectId = id;
      const dir = path.join(PROJECTS_DIR, id);
      mkdirSync(dir, {recursive: true});
      cb(null, dir);
    },
    filename: (_req, file, cb) => cb(null, 'source' + (path.extname(file.originalname).toLowerCase() || '.mp4')),
  }),
  limits: {fileSize: 8 * 1024 * 1024 * 1024},
});

const wrap =
  (fn: (req: express.Request, res: express.Response) => unknown | Promise<unknown>) =>
  async (req: express.Request, res: express.Response) => {
    try {
      const out = await fn(req, res);
      if (out !== undefined && !res.headersSent) res.json(out);
    } catch (e) {
      const err = e as Error;
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      res.status(status).json({error: err.message});
    }
  };

/* ---------- Health ---------- */

app.get(
  '/api/health',
  wrap(async () => {
    let ffmpeg: string | null = null;
    try {
      const {stdout} = await run(FFMPEG, ['-version']);
      ffmpeg = stdout.toString().split('\n')[0];
    } catch {
      ffmpeg = null;
    }
    return {ffmpeg, whisper: whisperStatus(), allModels: WHISPER_MODELS, defaultModel: DEFAULT_MODEL};
  }),
);

/* ---------- Projects ---------- */

app.get(
  '/api/projects',
  wrap(() =>
    readdirSync(PROJECTS_DIR)
      .filter((id) => existsSync(path.join(PROJECTS_DIR, id, 'project.json')))
      .map((id) => loadProject(id))
      .filter((p) => p.ready)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(({id, name, updatedAt, info}) => ({id, name, updatedAt, duration: info.duration})),
  ),
);

app.post(
  '/api/projects',
  upload.single('file'),
  wrap(async (req) => {
    const file = req.file;
    if (!file) throw new HttpError(400, 'Choose a video file to upload.');
    const id = (req as any).projectId as string;
    const dir = projectDir(id);
    let info: MediaInfo;
    try {
      info = await probe(file.path);
    } catch {
      rmSync(dir, {recursive: true, force: true});
      throw new HttpError(400, `"${file.originalname}" isn't a video ffmpeg can read. Try an MP4, MOV, MKV or WEBM file.`);
    }
    const project: Project = {
      id,
      name: path.parse(file.originalname).name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      info,
      ready: false,
      edit: {},
    };
    saveProject(project);

    const job = startJob('import', async (_job, update) => {
      update(0, 'Converting footage');
      const work = path.join(dir, 'work.mp4');
      await normalize(file.path, work, info.duration, info.hasAudio, (p) => update(p * 0.85, 'Converting footage'));
      const workInfo = await probe(work);
      if (workInfo.width > workInfo.height) {
        update(0.86, 'Preparing background');
        await makeBlurBackground(work, path.join(dir, 'bg.mp4'));
      }
      update(0.9, 'Reading audio');
      await extractWav(work, path.join(dir, 'audio.wav'));
      update(0.94, 'Drawing waveform');
      const peaks = await computePeaks(path.join(dir, 'audio.wav'));
      writeFileSync(path.join(dir, 'peaks.json'), JSON.stringify(peaks));
      const p = loadProject(id);
      p.info = workInfo;
      p.ready = true;
      p.edit = {segments: [{id: 'all', start: 0, end: workInfo.duration}]};
      saveProject(p);
      return {projectId: id};
    });
    return {projectId: id, jobId: job.id};
  }),
);

app.get('/api/projects/:id', wrap((req) => loadProject(String(req.params.id))));

app.put(
  '/api/projects/:id',
  wrap((req) => {
    const p = loadProject(String(req.params.id));
    if (typeof req.body?.name === 'string') p.name = req.body.name.slice(0, 120);
    if (req.body?.edit && typeof req.body.edit === 'object') p.edit = req.body.edit;
    saveProject(p);
    return {ok: true, updatedAt: p.updatedAt};
  }),
);

app.delete(
  '/api/projects/:id',
  wrap((req) => {
    rmSync(projectDir(String(req.params.id)), {recursive: true, force: true});
    return {ok: true};
  }),
);

app.get(
  '/api/projects/:id/peaks',
  wrap((req, res) => {
    res.sendFile(path.join(projectDir(String(req.params.id)), 'peaks.json'));
  }),
);

/* ---------- Silence removal ---------- */

app.post(
  '/api/projects/:id/silences',
  wrap(async (req) => {
    const p = loadProject(String(req.params.id));
    const strictness = Number(req.body?.strictness ?? 50);
    const params = strictnessToParams(strictness);
    const silences = await detectSilences(path.join(projectDir(p.id), 'audio.wav'), params.noiseDb, params.minSilence);
    const keep = keepRanges(silences, p.info.duration, params.padding);
    const kept = keep.reduce((s, r) => s + (r.end - r.start), 0);
    return {
      strictness,
      params,
      silences: silences.map((s) => ({start: s.start, end: Number.isFinite(s.end) ? s.end : p.info.duration})),
      keep,
      originalDuration: p.info.duration,
      keptDuration: kept,
    };
  }),
);

/* ---------- Captions ---------- */

app.post(
  '/api/projects/:id/transcribe',
  wrap((req) => {
    const p = loadProject(String(req.params.id));
    const model = (req.body?.model ?? DEFAULT_MODEL) as WhisperModel;
    const language = (req.body?.language ?? 'auto') as Language | 'auto';
    if (!WHISPER_MODELS.includes(model)) throw new HttpError(400, `Unknown Whisper model "${model}".`);
    if (!whisperStatus().installed) {
      throw new HttpError(409, 'Whisper is not installed yet. Run "npm run setup" in the reelcut folder, then try again.');
    }
    const job = startJob('transcribe', async (_job, update) => {
      if (!whisperStatus().models.includes(model)) {
        await ensureModel(model, (x) => update(x * 0.3, `Downloading the ${model} model`));
      }
      const base = whisperStatus().models.includes(model) ? 0.3 : 0;
      const {captions, language: detected} = await transcribeWav({
        wav: path.join(projectDir(p.id), 'audio.wav'),
        model,
        language,
        onProgress: (x) => update(base + x * (1 - base), 'Transcribing'),
      });
      return {captions, language: detected};
    });
    return {jobId: job.id};
  }),
);

/* ---------- Export ---------- */

app.post(
  '/api/projects/:id/render',
  wrap((req) => {
    const p = loadProject(String(req.params.id));
    const props = req.body?.props as EditorProps | undefined;
    const quality = (req.body?.quality ?? 'high') as Quality;
    if (!props || !Array.isArray(props.segments)) throw new HttpError(400, 'Missing edit to render.');
    const safeName = p.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'reel';
    const file = `${safeName}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.mp4`;
    const output = path.join(EXPORTS_DIR, file);
    const job = startJob('render', async (job, update) => {
      const signal: {cancel?: () => void} = {};
      job.cancel = () => signal.cancel?.();
      await renderReel({
        // The renderer's browser fetches footage straight from this server.
        props: {
          ...props,
          src: `http://localhost:${PORT}/media/${p.id}/work.mp4`,
          blurSrc: `http://localhost:${PORT}/media/${p.id}/bg.mp4`,
        },
        output,
        quality,
        signal,
        onProgress: (x, stage) => update(x, stage),
      });
      return {url: `/exports/${encodeURIComponent(file)}`, file, size: statSync(output).size};
    });
    return {jobId: job.id};
  }),
);

/* ---------- Jobs ---------- */

app.get(
  '/api/jobs/:id',
  wrap((req) => {
    const job = getJob(String(req.params.id));
    if (!job) throw new HttpError(404, 'This task is no longer running. The server may have restarted.');
    return publicJob(job);
  }),
);

app.delete(
  '/api/jobs/:id',
  wrap((req) => {
    const job = getJob(String(req.params.id));
    if (job && job.status === 'running') {
      job.cancel?.();
      job.status = 'cancelled';
    }
    return {ok: true};
  }),
);

/* ---------- Media ---------- */

const bgJobs = new Map<string, Promise<unknown>>();

app.get(/^\/media\/([a-f0-9-]{36})\/(work|bg)\.mp4$/, async (req, res) => {
  // The Remotion renderer's browser runs on another localhost port and reads footage from here.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
  try {
    const [id, kind] = [req.params[0], req.params[1]];
    const dir = projectDir(id);
    const file = path.join(dir, `${kind}.mp4`);
    if (kind === 'bg' && !existsSync(file)) {
      // Projects imported before backgrounds existed: make it on first use.
      if (!bgJobs.has(id)) bgJobs.set(id, makeBlurBackground(path.join(dir, 'work.mp4'), file).finally(() => bgJobs.delete(id)));
      await bgJobs.get(id);
    }
    res.sendFile(file, {acceptRanges: true});
  } catch {
    res.status(404).end();
  }
});
app.use('/exports', express.static(EXPORTS_DIR, {setHeaders: (res) => res.setHeader('Content-Disposition', 'attachment')}));

/* ---------- Frontend (production) ---------- */

const dist = path.join(ROOT, 'dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|media|exports).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  const url = process.env.NODE_ENV === 'production' ? `http://localhost:${PORT}` : 'http://localhost:5173';
  console.log(`\n  ReelCut is running → ${url}\n  Data folder: ${DATA_DIR}\n`);
  // Warm the Remotion bundle so the first export starts faster.
  getBundle().catch((e) => console.error('Could not bundle the Remotion composition:', e.message));
});
