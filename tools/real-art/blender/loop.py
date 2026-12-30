"""把 live.py 算好的一格一格接成頭尾相連的短片：最後那一段疊回開頭，再調一點對比與飽和。python loop.py 資料夾 輸出.mp4 [N=192] [FPS=24]"""
import sys, os, glob, subprocess, numpy as np
from PIL import Image
def grade(a):   # 對比、飽和一點點，暗部不壓死
    x = a.astype('f4') / 255; y = x.mean(2, keepdims=True); x = y + (x - y) * 1.16; return np.clip(x + .16 * (x - .5) * (1 - (2 * x - 1) ** 2), 0, 1)
if __name__ == '__main__':
    d, out = sys.argv[1:3]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 192; fps = sys.argv[4] if len(sys.argv) > 4 else '24'
    F = [f for f in sorted(glob.glob(d + '/[0-9]*.png'))]; L = len(F) - N; g = lambda i: grade(np.asarray(Image.open(F[i]).convert('RGB'))); h, w = g(0).shape[:2]; crf = os.environ.get('CRF', '21')
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (w, h), '-r', fps, '-i', '-', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for i in range(N):
        a = g(i)
        if i < L: k = (i + .5) / L; k = k * k * (3 - 2 * k); a = g(N + i) * (1 - k) + a * k
        p.stdin.write((a * 255 + .5).astype('u1').tobytes())
    p.stdin.close(); p.wait(); print(out, os.path.getsize(out))
