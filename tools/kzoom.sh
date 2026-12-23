#!/bin/sh
sh tools/kshot.sh "$1"; python3 -c "
from PIL import Image
a=Image.open('shots/phone-seat.png').convert('RGB').resize((585,1266),0)
s=Image.new('RGB',(2000,1500)); s.paste(a.crop((205,270,375,470)).resize((1020,1200),0),(0,0)); s.paste(a.crop((190,440,390,745)).resize((980,1495),0),(1020,0)); s.save('shots/_z.png')"
