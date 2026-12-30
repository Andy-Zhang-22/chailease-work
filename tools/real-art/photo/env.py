from PIL import Image; import numpy as np
a=Image.open('work/pano.jpg').convert('RGB'); W,H=2048,1024; w=int(W*220/360); h=int(w*a.height/a.width); a=np.asarray(a.resize((w,h),Image.LANCZOS)).astype('f4')/255
hz=int(h*.405); top=H//2-hz; e=np.zeros((H,W,3),'f4'); x=np.arange(W)-(W-w)//2; x=np.mod(x,2*w); x=np.where(x>=w,2*w-1-x,x); y=np.clip(np.arange(H)-top,0,h-1); e=a[y][:,x]
lin=np.where(e<=.04045,e/12.92,((e+.055)/1.055)**2.4); l=lin.mean(2,keepdims=True); lin=lin*(1+2.2*l**3); np.save('env.npy',lin[::-1].astype('f4')); print(e.shape,top,hz,h)
