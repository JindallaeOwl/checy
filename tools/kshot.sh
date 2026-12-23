#!/bin/sh
# 왕만 크게 잘라 레퍼런스와 나란히
timeout 50 node tools/shots.mjs phone-seat ${1:-} 2>&1 | cut -c1-900 && python3 -c "
from PIL import Image
a=Image.open('shots/phone-seat.png').convert('RGB').crop((0,400,1170,1640)); k=Image.open('ref/king.png').resize((1170,1111))
s=Image.new('RGB',(2340,1240)); s.paste(k,(0,0)); s.paste(a,(1170,0)); s.save('shots/_k.png')"
