"""
把 film.py 算好的一格一格調色、接成影片：python clip.py <格子資料夾> <輸出.mp4> [第一格.webp] [crf]
輸出 H.264（yuv420p、24 格、沒有聲音），手機與電腦的瀏覽器都能播。要有 ffmpeg。
"""
import sys, os, glob, subprocess
from PIL import Image
from post import tone
from rain import drops
T_ = os.environ.get('TOD', 'dusk'); WET = os.environ.get('WX') == 'rain'; LIFT = {'day': .8, 'dusk': .92}.get(T_, 1) if WET else 1   # 下雨那幾支：壓一點、加雨絲
SRC, OUT = sys.argv[1:3]; POSTER = sys.argv[3] if len(sys.argv) > 3 else ''; CRF = sys.argv[4] if len(sys.argv) > 4 else '23'
F = sorted(glob.glob(SRC + '/*.png')); w, h = Image.open(F[0]).size
p = subprocess.Popen([os.environ.get('FFMPEG', 'ffmpeg'), '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'slow', '-crf', CRF,
                      '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-vf', 'scale=out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', OUT], stdin=subprocess.PIPE)
for i, f in enumerate(F):
    im = tone(Image.open(f).convert('RGB'), lift=LIFT); im = drops(im, i, .8, T_) if WET else im; p.stdin.write(im.tobytes())
    if i == 0 and POSTER: im.save(POSTER, quality=84, method=6)
p.stdin.close(); print(p.wait(), len(F), os.path.getsize(OUT))
