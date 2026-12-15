#!/usr/bin/env bash
# Makes a 24-second test clip: synthetic speech with long pauses over a test pattern.
# Uses espeak-ng (Linux: apt install espeak-ng) or macOS's built-in `say`.
set -euo pipefail
cd "$(dirname "$0")" && mkdir -p footage && cd footage
lines=("Here is the thing nobody tells you about editing videos." "Most of your footage is just silence." "So cut it out automatically." "Then add big bold captions, word by word." "And your viewers will stay until the very end.")
ffmpeg -loglevel error -y -f lavfi -i anullsrc=r=22050:cl=mono -t 1.4 gap.wav
: > list.txt; echo "file 'gap.wav'" >> list.txt
for i in "${!lines[@]}"; do
  if command -v espeak-ng >/dev/null; then espeak-ng -s 155 -w "s$i.wav" "${lines[$i]}";
  else say -o "s$i.aiff" "${lines[$i]}" && ffmpeg -loglevel error -y -i "s$i.aiff" -ar 22050 -ac 1 "s$i.wav"; fi
  echo "file 's$i.wav'" >> list.txt; echo "file 'gap.wav'" >> list.txt
done
ffmpeg -loglevel error -y -f concat -safe 0 -i list.txt -ar 22050 -ac 1 speech.wav
ffmpeg -loglevel error -y -f lavfi -i "testsrc2=size=1280x720:rate=25" -i speech.wav -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac talk-horizontal.mp4
rm -f s*.wav s*.aiff gap.wav list.txt speech.wav
echo "Wrote $(pwd)/talk-horizontal.mp4"
