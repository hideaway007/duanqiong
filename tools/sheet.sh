#!/bin/bash
# 用法：tools/sheet.sh 前缀 宽度 名字...  把截图两列拼成一张
P=$1; W=$2; shift 2; cd "$(dirname "$0")/../shots"; I=(); for n in "$@"; do I+=(-i "$P-$n.png"); done; N=$#; F=""; R=$(( (N+1)/2 )); if (( N % 2 )); then I+=(-i "$P-${!N}.png"); fi
for ((i=0;i<R;i++)); do F+="[$((i*2))][$((i*2+1))]hstack[r$i];"; done; if (( R > 1 )); then for ((i=0;i<R;i++)); do F+="[r$i]"; done; F+="vstack=$R,scale=$W:-1"; else F+="[r0]scale=$W:-1"; fi
ffmpeg -v error -y "${I[@]}" -filter_complex "$F" sheet.png
