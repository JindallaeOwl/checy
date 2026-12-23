from PIL import Image
S='shots/'; o=lambda f,s:Image.open(f).convert('RGB').resize(s,Image.LANCZOS if f.startswith('ref') else 0)
# 폰 한 줄: 앉음, 집기, 나이트 처형, 왕의 손, 왕의 처형 / 데스크톱 한 줄
P=['p_open_phone_00_seat','p_open_phone_01_hold','p_kk_phone_11','p_his_phone_05','p_hisq_phone_08']
a=Image.new('RGB',(390*5,844)); [a.paste(o(S+f+'.png',(390,844)),(i*390,0)) for i,f in enumerate(P)]; a.save(S+'stage3_phone.png')
D=['p_open_desk_00_seat','p_open_desk_01_hold','p_far_desk_03','p_far_desk_07']
b=Image.new('RGB',(1440*2,900*2)); [b.paste(o(S+f+'.png',(1440,900)),(i%2*1440,i//2*900)) for i,f in enumerate(D)]; b.save(S+'stage3_desk.png')
r=Image.open('ref/style.png'); h=844; w=int(r.width*h/r.height); k=Image.open('ref/king.png'); kw=int(k.width*h/k.height)
c=Image.new('RGB',(w+390+kw+390,h)); c.paste(o('ref/style.png',(w,h)),(0,0)); c.paste(o(S+P[0]+'.png',(390,844)),(w,0)); c.paste(o('ref/king.png',(kw,h)),(w+390,0)); c.paste(o(S+P[3]+'.png',(390,844)),(w+390+kw,0)); c.save(S+'stage3_ref.png'); print(c.size)
