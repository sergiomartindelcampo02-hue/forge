import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {WhisperModel} from '@remotion/install-whisper-cpp';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const EXPORTS_DIR = path.join(DATA_DIR, 'exports');
export const WHISPER_DIR = path.join(ROOT, '.whisper', 'whisper.cpp');
export const MODELS_DIR = path.join(ROOT, '.whisper', 'models');

// whisper.cpp release used on every platform (Windows uses the prebuilt zip of this tag).
export const WHISPER_VERSION = '1.7.6';

export const DEFAULT_MODEL: WhisperModel =
  (process.env.WHISPER_MODEL as WhisperModel | undefined) ?? 'small';

export const PORT = Number(process.env.PORT ?? 3333);
export const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
export const FFPROBE = process.env.FFPROBE_PATH ?? 'ffprobe';
