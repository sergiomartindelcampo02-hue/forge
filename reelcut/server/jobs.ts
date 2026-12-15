import {randomUUID} from 'node:crypto';

export type JobStatus = 'running' | 'done' | 'error' | 'cancelled';

export type Job = {
  id: string;
  kind: string;
  status: JobStatus;
  progress: number;
  stage: string;
  error?: string;
  result?: unknown;
  cancel?: () => void;
};

const jobs = new Map<string, Job>();

export const startJob = (
  kind: string,
  work: (job: Job, update: (progress: number, stage?: string) => void) => Promise<unknown>,
): Job => {
  const job: Job = {id: randomUUID(), kind, status: 'running', progress: 0, stage: 'Starting'};
  jobs.set(job.id, job);
  const update = (progress: number, stage?: string) => {
    job.progress = Math.max(0, Math.min(1, progress));
    if (stage) job.stage = stage;
  };
  work(job, update)
    .then((result) => {
      if (job.status === 'cancelled') return;
      job.result = result;
      job.progress = 1;
      job.status = 'done';
      job.stage = 'Done';
    })
    .catch((e: Error) => {
      if (job.status === 'cancelled') return;
      console.error(`[${kind}]`, e);
      job.status = 'error';
      job.error = e.message;
    });
  return job;
};

export const getJob = (id: string) => jobs.get(id);

export const publicJob = (job: Job) => {
  const {cancel: _cancel, ...rest} = job;
  return rest;
};
