# 필름 여러 장을 한 장으로: strip.py 접두어 출력 [열] [폭]
import sys,glob
from PIL import Image
fs=sorted(glob.glob(f'shots/{sys.argv[1]}*.png')); c=int(sys.argv[3]) if len(sys.argv)>3 else 4; w=int(sys.argv[4]) if len(sys.argv)>4 else 460
I=[Image.open(f).convert('RGB') for f in fs]; h=round(I[0].height*w/I[0].width); o=Image.new('RGB',(c*w,-(-len(I)//c)*h))
for i,q in enumerate(I): o.paste(q.resize((w,h),Image.NEAREST if q.width<=w else Image.LANCZOS),(i%c*w,i//c*h))
o.save(sys.argv[2])
