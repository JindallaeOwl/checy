#!/bin/bash
# 왕의 몸짓을 셋씩 나눠 동시에 찍는다. poses.sh [phone|desk] [AT] [이름...]
D=${1:-phone}; A=${2:-1.9}; shift 2; N=(${@:-invite crystal table pray loom halt clap}); rm -f shots/p_poses[0-2]_$D*
for k in 0 1 2; do L=(); for i in "${!N[@]}"; do [ $((i%3)) = $k ] && L+=(${N[$i]}); done; [ ${#L[@]} = 0 ] || (IFS=,; TAG=$k SEE="${L[*]}" AT=$A timeout 110 node tools/play.mjs poses $D 2>&1 | grep -E "^ERR|ERROR|error:") & done; wait
