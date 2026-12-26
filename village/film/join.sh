#!/bin/sh
# Joins the six clips and the sound: sh film/join.sh <folder with the clips> <out.mp4>
set -e; D=$1; HERE=$(dirname "$0"); : > "$D/list.txt"; for s in down stalls fountain bridge lake evening; do echo "file '$D/$s.mkv'" >> "$D/list.txt"; done
python3 "$HERE/sound.py" "$D" "$D/sound.wav"
ffmpeg -v error -y -f concat -safe 0 -i "$D/list.txt" -i "$D/sound.wav" -vf "fade=t=in:d=0.5,fade=t=out:st=29.2:d=0.8,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 25 -maxrate 16M -bufsize 24M -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -t 30 -movflags +faststart "$2"
