#!/usr/bin/env bash
# Rebuilds the finished film: ./make.sh [out.mp4]. Needs node with playwright, python3 with numpy, and ffmpeg.
set -euo pipefail; cd "$(dirname "$0")"; out=${1:-the-moon-helps.mp4}; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
python3 music.py "$tmp/music.wav" & node render.js --film "$tmp/frames" 4; wait
ffmpeg -v error -y -framerate 24 -i "$tmp/frames/f%04d.jpg" -i "$tmp/music.wav" -c:v libx264 -preset fast -crf 21 -pix_fmt yuv420p -color_range tv -vf scale=out_range=tv -af loudnorm=I=-16:TP=-1.5 -ar 44100 -c:a aac -b:a 192k -movflags +faststart "$out"
