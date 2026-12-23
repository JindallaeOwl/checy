#!/bin/sh
# 고른 버전 | 직전 | 지금, 팔 부분만
timeout 55 node tools/shots.mjs desk-seat phone-seat 2>&1 | cut -c1-60; python3 -c "
from PIL import Image
s=Image.new('RGB',(2040,1240))
for i,f in enumerate(['/root/.claude/uploads/92da4daf-5009-55c2-a7be-bdca16dcdc00/70e4322c-image.png','shots/_prev-desk.png','shots/desk-seat.png']): s.paste(Image.open(f).convert('RGB').crop((530,280,905,620)).resize((675,612),0),(i*680,0))
a=Image.open('shots/phone-seat.png').convert('RGB').crop((200,900,960,1520)); s.paste(a,(0,620)); s.save('shots/_arm.png')"
