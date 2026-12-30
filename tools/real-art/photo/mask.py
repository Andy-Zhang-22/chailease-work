import cv2,numpy as np
A=cv2.imread('work/pano.jpg'); H,W=A.shape[:2]; f=A.astype(np.float32); L=f@np.array([.1,.6,.3],np.float32)
g=cv2.GaussianBlur(f,(0,0),1.2); gx=np.abs(cv2.Sobel(g,cv2.CV_32F,1,0)).max(2)+np.abs(cv2.Sobel(g,cv2.CV_32F,0,1)).max(2)
hz=np.interp(np.arange(W),[0,300,700,1100,3840],[640,655,672,690,690])[None]; yy=np.arange(H)[:,None]
B,G,R=f[...,0],f[...,1],f[...,2]; cand=(gx<34)&(B>R-6)&(L>95)&(yy<hz)
c=cand.astype(np.uint8); c[:60]=1; n,lab=cv2.connectedComponents(c,connectivity=4); m=(lab==lab[5,5]).astype(np.uint8)
m=cv2.dilate(m,np.ones((5,5),np.uint8)); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
cv2.imwrite('work/m0.png',m*255); v=f.copy(); v[m>0]=v[m>0]*.3+np.array([200,0,200])*.7; cv2.imwrite('work/p.jpg',np.vstack([v[380:860,:1920],v[380:860,1920:]]))
