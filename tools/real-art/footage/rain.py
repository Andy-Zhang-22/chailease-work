"""雨絲：1600×900、240 格（10 秒）首尾相接的灰階雨，clip.sh 疊在真實影片上。 python rain.py 輸出.mkv"""
import cv2,numpy as np,subprocess,sys
W,H,N=1600,900,240; P=1024; bl=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
def layer(seed,n,ln,wd,al,soft):
    r=np.random.RandomState(seed); T=np.zeros((P,W+200),np.float32)
    for _ in range(n):
        x,y,v=r.uniform(0,W+200),r.uniform(0,P),r.uniform(.35,1)*al
        for o in (-P,0,P): cv2.line(T,(int(x*8),int((y+o)*8)),(int((x-ln*.14)*8),int((y+o+ln)*8)),float(v),wd,cv2.LINE_AA,3)
    return bl(T,soft)
L=[(layer(1,1500,24,1,.30,.6),13),(layer(2,620,44,1,.40,.7),20),(layer(3,60,92,2,.42,1.5),29)]
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s',f'{W}x{H}','-r','24','-i','-','-c:v','ffv1',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(N):
    s=0
    for T,c in L:
        o=int(round(P*c*i/N))%P; k=np.tile(np.roll(T,o,0),(1,1))[:H]; s=s+k[:,100:100+W]
    p.stdin.write((np.clip(s,0,.62)*255).astype(np.uint8).tobytes())
p.stdin.close(); p.wait()
