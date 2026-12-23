# 여러 그림을 한 장에: tile.py 결과.png 칸너비 열수 "x,y,w,h" 그림...
import sys; from PIL import Image
o,w,n,c,*F=sys.argv[1:]; w=int(w);n=int(n); c=[int(q) for q in c.split(',')] if ',' in c else None
I=[Image.open(f).convert('RGB') for f in F]; I=[i.crop((c[0],c[1],c[0]+c[2],c[1]+c[3])) if c else i for i in I]; h=I[0].height*w//I[0].width
a=Image.new('RGB',(w*n,h*((len(I)+n-1)//n)))
for k,i in enumerate(I): a.paste(i.resize((w,h),Image.LANCZOS if w<i.width else 0),(k%n*w,k//n*h))
a.save(o)
