#!/bin/bash
# ./make.sh <film> <frames in one loop> <passes> <work folder> <out.mp4> [plays]
# Draws a film on four cores, melts the last second into the first so the loop has no seam, and writes an MP4.
set -e
film=$1 n=$2 passes=$3 dir=$4 out=$5 plays=${6:-2} fade=24
cd "$(dirname "$0")"; mkdir -p "$dir"
total=$((n + fade)); pids=()
for k in 0 1 2 3; do node render.js "$film" "$dir" $((total * k / 4)) $((total * (k + 1) / 4)) "$passes" 1920 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
have=$(ls "$dir"/f*.jpg | wc -l); [ "$have" -ge "$total" ] || { echo "only $have of $total frames"; exit 1; }
one="$dir/loop.mp4"
ffmpeg -loglevel error -y -framerate 24 -i "$dir/f%04d.jpg" -filter_complex "[0]format=gbrp,split=3[a][b][c];[a]trim=end_frame=$fade,setpts=PTS-STARTPTS[a1];[b]trim=start_frame=$n:end_frame=$total,setpts=PTS-STARTPTS[b1];[c]trim=start_frame=$fade:end_frame=$n,setpts=PTS-STARTPTS[c1];[a1][b1]blend=all_expr='A*N/$fade+B*(1-N/$fade)'[h];[h][c1]concat=n=2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]" -map "[v]" -r 24 -c:v libx264 -preset medium -crf 21 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart "$one"
ffmpeg -loglevel error -y -stream_loop $((plays - 1)) -i "$one" -c copy -movflags +faststart "$out"
ffprobe -loglevel error -show_entries stream=width,height,nb_frames,duration -of csv=p=0 "$out"; ls -lh "$out"
