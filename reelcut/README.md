# ReelCut

A local video editor that turns raw talking footage into vertical videos for Reels, TikTok and Shorts.

- **Upload** any MP4, MOV, MKV or WEBM, vertical or horizontal.
- **Cut silences** with ffmpeg. One slider sets how strict it is, from gentle (only long pauses) to tight jump cuts.
- **Captions** with Whisper, running on your computer. Big, bold and word by word, with three typefaces, colors, size and position. Fix any word in the transcript.
- **Motion** made with Remotion: zooms (smooth, punch, slow push), transitions between clips (crossfade, slide, wipe, zoom blur, white flash), a hook headline, keyword pop, name tag, follow prompt and a progress bar.
- **Timeline** with graphics, zoom, video, caption and audio tracks. Drag and resize items, split clips (`S`), delete (`Delete`), undo (`Ctrl/Cmd+Z`).
- **Export** a 1080×1920 MP4 at 30 fps.

Nothing is uploaded anywhere. Footage, projects and exports stay in `reelcut/data/`.

---

## Install, step by step

You need four things: **Node.js**, **ffmpeg**, **git** and a **C/C++ compiler** (to build Whisper once). Then two commands.

### 1. Node.js 20 or newer

Check with `node -v`. If it's missing or older than 20, install the LTS version from <https://nodejs.org>.

### 2. ffmpeg

Check with `ffmpeg -version`. If the command isn't found:

**macOS** (with [Homebrew](https://brew.sh)):

```bash
brew install ffmpeg
```

**Windows**, in PowerShell:

```powershell
winget install --id Gyan.FFmpeg
```

Close and reopen the terminal afterwards so `ffmpeg` is on your PATH.

**Ubuntu / Debian:**

```bash
sudo apt update && sudo apt install ffmpeg
```

**Fedora:** `sudo dnf install ffmpeg` (enable RPM Fusion first). **Arch:** `sudo pacman -S ffmpeg`.

Run `ffmpeg -version` again; it should print a version line. ReelCut also uses `ffprobe`, which comes with ffmpeg.

### 3. git and a compiler (for Whisper)

Whisper runs through [whisper.cpp](https://github.com/ggerganov/whisper.cpp), which is downloaded and compiled on your machine the first time.

- **macOS:** `xcode-select --install` (gives you git, make and clang).
- **Ubuntu / Debian:** `sudo apt install git build-essential cmake`
- **Windows:** install [git](https://git-scm.com/download/win). Whisper is downloaded as a prebuilt program, no compiler needed.

### 4. Install ReelCut

```bash
cd reelcut
npm install
npm run setup
```

`npm run setup` checks ffmpeg, builds whisper.cpp into `reelcut/.whisper/` and downloads the **small** Whisper model (about 470 MB, multilingual). For a quicker download pick another model:

```bash
npm run setup -- base       # 140 MB, faster, a bit less accurate
npm run setup -- small.en   # English only
```

You can also pick a model in the Captions panel; any model you haven't downloaded is fetched the first time you use it.

### 5. Start it

```bash
npm start
```

Open <http://localhost:3333>. The first export downloads a headless Chrome for Remotion (about 100 MB, once).

For development with hot reload use `npm run dev` and open <http://localhost:5173>.

---

## How to use it

1. **Drop your footage** on the start screen. It's converted once to an edit-friendly MP4, so editing stays smooth.
2. **Cut silences.** Press *Remove silences*, then drag the slider. The strip shows your whole recording with the parts being removed hatched out. The panel spells out what the setting does, e.g. "cuts pauses longer than 0.73s quieter than −37 dB, keeping 0.16s around speech".
3. **Captions.** Choose the spoken language (or detect automatically) and press *Generate captions*. Pick *One word at a time* or *Three words, highlighted*, then typeface, color, size, height and outline. Click a word in the transcript to correct it.
4. **Motion.** *Punch in on every other clip* gives jump cuts instant energy. Set a transition for every cut at once, or click a diamond on the video track for one cut. Add graphics at the playhead and edit their text in the panel; drag them on the timeline to move, drag their right edge to resize.
5. **Footage.** For horizontal footage choose *Whole shot, blurred fill* or *Crop to fill* with a framing slider. Tick *Show app overlays* under the preview to see where TikTok/Reels buttons will cover the video.
6. **Export.** Choose a quality and press *Export video*. The MP4 is saved in `reelcut/data/exports/` and offered as a download.

### Keyboard

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Step one frame (hold Shift for one second) |
| S | Split clip at playhead |
| Z | Add zoom at playhead |
| Delete / Backspace | Delete selected clip, zoom, graphic, word or transition |
| Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z | Undo, redo |

---

## How it works

```
reelcut/
  server/            Express API (port 3333)
    ffmpeg.ts        import, silencedetect, waveform, blurred backgrounds
    whisper.ts       whisper.cpp via @remotion/install-whisper-cpp, word timing
    render.ts        @remotion/renderer: bundles once, renders 1080x1920 H.264
  src/remotion/      the composition, shared by the live preview and the export
    Reel.tsx         footage (TransitionSeries), zooms, captions, progress bar
    Graphics.tsx     hook, keyword, name tag, follow prompt
    layout.ts        maps kept clips + transitions to output frames, places words
  src/app/           the editor UI (React + @remotion/player)
  tests/             Playwright end-to-end test and a test-footage generator
```

- **Silence removal** runs `ffmpeg -af silencedetect` on a 16 kHz copy of the audio. Strictness 0–100 maps to a noise threshold (−50 to −25 dB), a minimum pause (1.2 s to 0.25 s) and padding kept around speech (0.25 s to 0.08 s). The kept ranges become clips; nothing is re-encoded until export.
- **Captions** use whisper.cpp with word-level timestamps. Word start times come from Whisper's DTW alignment, which stays accurate around pauses, so captions stay in sync after silences are cut. Captions are stored against the original recording, so re-cutting silences never breaks them.
- **Preview and export use the same Remotion composition**, so what you see is what you get.

---

## Test

```bash
pip install playwright && python -m playwright install chromium
bash tests/make_footage.sh                 # needs espeak-ng (Linux) or macOS `say`
npm start                                  # in another terminal
BASE=http://localhost:3333 python tests/e2e_test.py tests/footage/talk-horizontal.mp4
```

The test uploads the clip, removes silences at two strictness levels, transcribes with the `base` model, edits a word, adds zooms, transitions and graphics, drags a graphic and checks undo/redo, checks the project survives a reload, then exports and verifies the file is 1080×1920 H.264 with audio and a visible progress bar. Screenshots go to `tests/results/`.

---

## Troubleshooting

- **"ffmpeg isn't installed"**: follow step 2, then restart `npm start`. If ffmpeg lives somewhere unusual, set `FFMPEG_PATH` and `FFPROBE_PATH`.
- **"Whisper is not installed yet"**: run `npm run setup`. If the build fails, check step 3 and delete `reelcut/.whisper/whisper.cpp` before retrying.
- **Captions in the wrong language**: set the language in the Captions panel instead of detecting automatically, and use a multilingual model (names without `.en`).
- **Export can't download Chrome** (offline or a strict firewall): point Remotion at an installed Chrome or Chromium with `REMOTION_BROWSER_EXECUTABLE=/path/to/chrome npm start`.
- **Exports are slow**: rendering is CPU-bound, roughly 2–6× the video length depending on your machine. *Crop to fill* renders faster than *blurred fill*.
- **Port 3333 is taken**: `PORT=4000 npm start`.

## License note

Remotion is free for individuals and companies with up to three people. Larger companies need a [Remotion company license](https://www.remotion.dev/license); set `REMOTION_LICENSE_KEY` to use one.
