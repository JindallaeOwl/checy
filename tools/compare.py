# 레퍼런스와 나란히 붙인 비교판을 만든다
from PIL import Image
import numpy as np
ref=Image.open('ref/style.png').convert('RGB')
d=Image.open('shots/desk-seat.png').convert('RGB'); p=Image.open('shots/phone-seat.png').convert('RGB'); f=Image.open('shots/phone-first.png').convert('RGB'); b=Image.open('shots/phone-board.png').convert('RGB')
W=1990;s=Image.new('RGB',(W,538+20+625),(229,233,244))
s.paste(ref,(0,0)); dd=d.crop((0,0,1440,900)).resize((720,450),0).resize((980,612),0).crop((0,0,980,538)); s.paste(d.resize((980,612),1).crop((0,0,980,538)),(1010,0)); s.paste(ref.crop((250,100,750,538)).resize((713,625),0),(0,558))
q=p.resize((585,1266),0).crop((0,150,585,775)); s.paste(q,(723,558)); q=f.resize((585,1266),0).crop((0,150,585,775)); s.paste(q,(1318,558))
s.save('shots/_cmp.png')
pal={tuple(int(h[i:i+2],16) for i in (0,2,4)):h for h in('0f1220','333645','616676','848899','bdc2d0','e5e9f4')}
for n,i in (('desk',d),('phone',p),('first',f),('board',b)):
    c=np.asarray(i).reshape(-1,3); u,k=np.unique(c,axis=0,return_counts=True)
    print(n,{pal.get(tuple(map(int,x)),'BAD'+str(x)):round(100*int(y)/len(c),1) for x,y in zip(u,k)})
