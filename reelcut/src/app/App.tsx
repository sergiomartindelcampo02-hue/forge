import {useCallback, useEffect, useRef, useState} from 'react';
import {api, pollJob, uploadVideo, type Health, type Project, type ProjectSummary} from './api';
import {Editor} from './Editor';
import {formatTime} from './state';

const LAST = 'reelcut:last-project';

export const App = () => {
  const [health, setHealth] = useState<Health | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
    const last = localStorage.getItem(LAST);
    if (last) {
      api
        .project(last)
        .then((p) => p.ready && setProject(p))
        .catch(() => localStorage.removeItem(LAST))
        .finally(() => setBooting(false));
    } else {
      setBooting(false);
    }
  }, []);

  const open = useCallback(async (id: string) => {
    const p = await api.project(id);
    localStorage.setItem(LAST, id);
    setProject(p);
  }, []);

  const close = useCallback(() => {
    localStorage.removeItem(LAST);
    setProject(null);
  }, []);

  if (booting) return <div className="boot" aria-busy="true" />;
  if (project) return <Editor key={project.id} project={project} health={health} onClose={close} />;
  return <Welcome health={health} onOpen={open} />;
};

const Welcome = ({health, onOpen}: {health: Health | null; onOpen: (id: string) => Promise<void>}) => {
  const [recent, setRecent] = useState<ProjectSummary[]>([]);
  const [status, setStatus] = useState<{label: string; progress: number} | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.projects().then(setRecent).catch(() => undefined);
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setStatus({label: 'Uploading', progress: 0});
      const {jobId} = await uploadVideo(file, (p) => setStatus({label: 'Uploading', progress: p}));
      const job = await pollJob<{projectId: string}>(jobId, (j) => setStatus({label: j.stage, progress: j.progress}));
      if (job.status !== 'done' || !job.result) throw new Error(job.error ?? 'Import failed.');
      await onOpen(job.result.projectId);
    } catch (e) {
      setError((e as Error).message);
      setStatus(null);
    }
  };

  const remove = async (id: string) => {
    await api.remove(id);
    setRecent((r) => r.filter((p) => p.id !== id));
  };

  return (
    <main className="welcome">
      <header className="welcome-head">
        <Wordmark />
        <p className="welcome-lede">Turn raw talking footage into a captioned vertical video. Everything runs on this computer.</p>
      </header>

      <SetupNotice health={health} />

      <section
        className={`dropzone${dragging ? ' is-dragging' : ''}${status ? ' is-busy' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
      >
        <div className="dropzone-film" aria-hidden="true" />
        {status ? (
          <div className="dropzone-progress" role="status">
            <strong>{status.label}…</strong>
            <Meter value={status.progress} />
            <span className="muted">Large files take a minute: the footage is converted once so editing stays smooth.</span>
          </div>
        ) : (
          <>
            <h1>Drop your raw footage here</h1>
            <p className="muted">MP4, MOV, MKV or WEBM, any orientation.</p>
            <button className="btn btn-primary" onClick={() => input.current?.click()}>
              Choose a video
            </button>
            <input
              ref={input}
              type="file"
              accept="video/*,.mkv,.mov"
              hidden
              data-testid="file-input"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </>
        )}
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {recent.length > 0 ? (
        <section className="recent">
          <h2>Pick up where you left off</h2>
          <ul>
            {recent.map((p) => (
              <li key={p.id}>
                <button className="recent-open" onClick={() => onOpen(p.id)}>
                  <span className="recent-name">{p.name}</span>
                  <span className="muted tabular">
                    {formatTime(p.duration)} of footage, edited {new Date(p.updatedAt).toLocaleDateString()}
                  </span>
                </button>
                <button className="btn btn-quiet" onClick={() => remove(p.id)} aria-label={`Delete ${p.name}`}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
};

export const Wordmark = () => (
  <span className="wordmark" aria-label="ReelCut">
    <span className="wordmark-reel">Reel</span>
    <span className="wordmark-cut">Cut</span>
  </span>
);

export const Meter = ({value}: {value: number}) => (
  <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <div className="meter-fill" style={{width: `${Math.round(value * 100)}%`}} />
  </div>
);

const SetupNotice = ({health}: {health: Health | null}) => {
  if (!health) {
    return (
      <p className="notice" role="alert">
        Can't reach the ReelCut server. Start it with <code>npm start</code> in the reelcut folder.
      </p>
    );
  }
  if (!health.ffmpeg) {
    return (
      <p className="notice" role="alert">
        ffmpeg isn't installed, so footage can't be imported. Install it (see README), then restart the server.
      </p>
    );
  }
  if (!health.whisper.installed || health.whisper.models.length === 0) {
    return (
      <p className="notice">
        Captions need Whisper. Run <code>npm run setup</code> once to install it; you can edit without it meanwhile.
      </p>
    );
  }
  return null;
};
