export OMP_NUM_THREADS=1 OPENCV_FOR_THREADS_NUM=1
enc(){ ffmpeg -v error -y -framerate 24 -i $1/%04d.png -c:v libx264 -profile:v high -pix_fmt yuv420p -preset veryslow -crf ${2:-27} -movflags +faststart -an $1.mp4; }
for w in 0 1; do for t in day dusk; do for f in d m w; do n=$f-$t$w; [ -f out/$n.mp4 ] && continue
 for i in 0 1 2 3; do I0=$i IS=4 python3 film.py $f $t $w out/$n >out/$n.log 2>&1 & done; wait; enc out/$n; echo $n $(ls out/$n | wc -l) $(stat -c%s out/$n.mp4) $(date +%T); done; done; done
