import {existsSync, mkdirSync, readdirSync} from 'node:fs';
import type {Caption} from '@remotion/captions';
import {
  downloadWhisperModel,
  toCaptions,
  transcribe,
  type Language,
  type WhisperModel,
} from '@remotion/install-whisper-cpp';
import path from 'node:path';
import {MODELS_DIR, WHISPER_DIR, WHISPER_VERSION} from './config';

// Mirrors where @remotion/install-whisper-cpp puts the binary for versions >= 1.7.4.
const whisperBinary = () =>
  path.join(WHISPER_DIR, 'build', 'bin', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');

export const WHISPER_MODELS: WhisperModel[] = ['tiny', 'base', 'small', 'medium', 'large-v3-turbo', 'tiny.en', 'base.en', 'small.en', 'medium.en'];

export const whisperStatus = () => {
  const installed = existsSync(whisperBinary()) || existsSync(path.join(WHISPER_DIR, 'whisper-cli.exe'));
  const models = existsSync(MODELS_DIR)
    ? readdirSync(MODELS_DIR)
        .filter((f) => f.startsWith('ggml-') && f.endsWith('.bin'))
        .map((f) => f.slice(5, -4) as WhisperModel)
        .filter((m) => WHISPER_MODELS.includes(m))
    : [];
  return {installed, models};
};

export const ensureModel = async (model: WhisperModel, onProgress: (p: number) => void) => {
  mkdirSync(MODELS_DIR, {recursive: true});
  await downloadWhisperModel({model, folder: MODELS_DIR, printOutput: false, onProgress: (d, t) => onProgress(t ? d / t : 0)});
};

const NOISE = /^\s*[[(].*[\])]\s*$/; // [BLANK_AUDIO], (music), [Applause]…

/** whisper.cpp sometimes splits a word into several tokens; glue pieces without a leading space back on. */
export const mergeWordPieces = (captions: Caption[]): Caption[] => {
  const out: Caption[] = [];
  for (const c of captions) {
    if (!c.text.trim() || NOISE.test(c.text)) continue;
    const prev = out[out.length - 1];
    const isContinuation = prev && !/^\s/.test(c.text) && !/^[¿¡"'(]/.test(c.text);
    if (isContinuation) {
      prev.text += c.text;
      prev.endMs = Math.max(prev.endMs, c.endMs);
    } else {
      out.push({...c, text: out.length === 0 ? c.text.trim() : ' ' + c.text.trim()});
    }
  }
  return out;
};

/**
 * whisper.cpp's segment offsets drift into pauses (a word "lasts" through the following silence),
 * which breaks captions once silences are cut. The DTW timestamp tracks speech much better
 * (it lands ~200 ms after the word starts), so rebuild start/end times from it.
 */
export const retimeFromDtw = (captions: Caption[]): Caption[] => {
  const LEAD = 200;
  const starts = captions.map((c) => (c.timestampMs === null ? c.startMs : Math.max(0, c.timestampMs - LEAD)));
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 40);
  return captions.map((c, i) => {
    const start = starts[i];
    const next = starts[i + 1];
    // Rough spoken length of the word, used when a pause follows it.
    const spoken = Math.min(1100, 180 + c.text.trim().length * 55);
    const end = next === undefined ? start + spoken : Math.min(next, start + spoken);
    return {...c, startMs: Math.round(start), endMs: Math.round(Math.max(end, start + 80))};
  });
};

// whisper.cpp writes to a fixed temp file in the working directory, so run one transcription at a time.
let queue: Promise<unknown> = Promise.resolve();

export const transcribeWav = (args: Parameters<typeof transcribeNow>[0]) => {
  const next = queue.then(() => transcribeNow(args));
  queue = next.catch(() => undefined);
  return next;
};

const transcribeNow = async ({
  wav,
  model,
  language,
  onProgress,
}: {
  wav: string;
  model: WhisperModel;
  language: Language | 'auto';
  onProgress: (p: number) => void;
}): Promise<{captions: Caption[]; language: string}> => {
  const {installed} = whisperStatus();
  if (!installed) {
    throw new Error('Whisper is not installed yet. Run "npm run setup" in the reelcut folder, then try again.');
  }
  const output = await transcribe({
    inputPath: wav,
    whisperPath: WHISPER_DIR,
    whisperCppVersion: WHISPER_VERSION,
    model,
    modelFolder: MODELS_DIR,
    tokenLevelTimestamps: true,
    splitOnWord: true,
    language: language as Language,
    printOutput: false,
    onProgress,
  });
  const {captions} = toCaptions({whisperCppOutput: output});
  return {captions: retimeFromDtw(mergeWordPieces(captions)), language: output.result.language};
};
