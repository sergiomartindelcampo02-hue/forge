import type {Caption} from '@remotion/captions';
import type {EditorProps} from '../remotion/types';

export type MediaInfo = {duration: number; width: number; height: number; fps: number; hasAudio: boolean};

export type EditState = Omit<EditorProps, 'src' | 'sourceWidth' | 'sourceHeight'> & {
  strictness: number | null;
  model: string;
  language: string;
};

export type Project = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  info: MediaInfo;
  ready: boolean;
  edit: Partial<EditState>;
};

export type ProjectSummary = {id: string; name: string; updatedAt: number; duration: number};

export type Health = {
  ffmpeg: string | null;
  whisper: {installed: boolean; models: string[]};
  allModels: string[];
  defaultModel: string;
};

export type Job<T = unknown> = {
  id: string;
  kind: string;
  status: 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  stage: string;
  error?: string;
  result?: T;
};

export type SilenceResult = {
  strictness: number;
  params: {noiseDb: number; minSilence: number; padding: number};
  silences: {start: number; end: number}[];
  keep: {start: number; end: number}[];
  originalDuration: number;
  keptDuration: number;
};

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Lost connection to the ReelCut server. Check that "npm start" is still running.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
  return body as T;
};

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: {'content-type': 'application/json'},
  body: JSON.stringify(body),
});

export const api = {
  health: () => request<Health>('/api/health'),
  projects: () => request<ProjectSummary[]>('/api/projects'),
  project: (id: string) => request<Project>(`/api/projects/${id}`),
  peaks: (id: string) => request<number[]>(`/api/projects/${id}/peaks`),
  save: (id: string, edit: Partial<EditState>, name?: string) => request<{ok: true}>(`/api/projects/${id}`, json('PUT', {edit, name})),
  remove: (id: string) => request<{ok: true}>(`/api/projects/${id}`, {method: 'DELETE'}),
  silences: (id: string, strictness: number) => request<SilenceResult>(`/api/projects/${id}/silences`, json('POST', {strictness})),
  transcribe: (id: string, model: string, language: string) =>
    request<{jobId: string}>(`/api/projects/${id}/transcribe`, json('POST', {model, language})),
  render: (id: string, props: EditorProps, quality: string) =>
    request<{jobId: string}>(`/api/projects/${id}/render`, json('POST', {props, quality})),
  job: <T>(id: string) => request<Job<T>>(`/api/jobs/${id}`),
  cancelJob: (id: string) => request<{ok: true}>(`/api/jobs/${id}`, {method: 'DELETE'}),
};

/** Uploads with progress (fetch can't report upload progress). */
export const uploadVideo = (file: File, onProgress: (p: number) => void) =>
  new Promise<{projectId: string; jobId: string}>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/projects');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || '{}');
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body.error ?? 'Upload failed.'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check that the ReelCut server is running.'));
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });

export const pollJob = async <T>(jobId: string, onUpdate: (job: Job<T>) => void): Promise<Job<T>> => {
  for (;;) {
    const job = await api.job<T>(jobId);
    onUpdate(job);
    if (job.status !== 'running') return job;
    await new Promise((r) => setTimeout(r, 500));
  }
};

export type {Caption};
