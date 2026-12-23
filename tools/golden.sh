#!/bin/bash
# 그림 비교를 네 갈래로 나눠 함께 돌린다. tools/golden.sh save|check phone|desk
for i in 0 1 2 3; do timeout 110 node tools/golden.mjs $1 $2 $i > shots/golden_$i.log 2>&1 & done; wait; cat shots/golden_?.log | grep -v "다른 픽셀 0 " | sort | uniq -c; echo "같은 그림 $(cat shots/golden_?.log | grep -c '다른 픽셀 0 ')"
