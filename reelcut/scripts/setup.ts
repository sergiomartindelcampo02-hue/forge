/**
 * One-time setup: checks ffmpeg, builds whisper.cpp and downloads a Whisper model.
 *   npm run setup                 -> uses the "small" model (multilingual, ~466 MB)
 *   npm run setup -- base         -> smaller/faster model
 */
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {downloadWhisperModel, installWhisperCpp, type WhisperModel} from '@remotion/install-whisper-cpp';
import {DEFAULT_MODEL, FFMPEG, FFPROBE, MODELS_DIR, WHISPER_DIR, WHISPER_VERSION} from '../server/config';

const model = (process.argv[2] as WhisperModel | undefined) ?? DEFAULT_MODEL;

const check = (bin: string) => {
  try {
    const out = execFileSync(bin, ['-version'], {encoding: 'utf8'});
    console.log(`✔ ${out.split('\n')[0]}`);
  } catch {
    console.error(`✘ ${bin} was not found. Install ffmpeg first (see README.md), then run "npm run setup" again.`);
    process.exit(1);
  }
};

check(FFMPEG);
check(FFPROBE);

console.log(`\nInstalling whisper.cpp ${WHISPER_VERSION} into .whisper/ (this compiles it, a few minutes the first time)…`);
await installWhisperCpp({to: WHISPER_DIR, version: WHISPER_VERSION, printOutput: true});

mkdirSync(MODELS_DIR, {recursive: true});
console.log(`\nDownloading Whisper model "${model}"…`);
let last = -1;
await downloadWhisperModel({
  model,
  folder: MODELS_DIR,
  printOutput: false,
  onProgress: (downloaded, total) => {
    const pct = Math.floor((downloaded / total) * 100);
    if (pct !== last && pct % 5 === 0) {
      last = pct;
      process.stdout.write(`\r  ${pct}%`);
    }
  },
});
console.log(`\n✔ Ready. Start the editor with: npm start`);
