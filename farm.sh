# bash farm.sh rain_<場景>_<構圖>  或  fly_<場景>_<時段>_<構圖>  或  look_<場景>_<構圖>（空拍預覽：每 8 格一張、小圖）
set -eo pipefail; IFS=_ read K A B C <<< "$1"; H=tools/real-art/blender; export NOPH=1 MOON=$PWD/$H/moon.jpg CLD=/tmp/clouds; mkdir -p farm-out
try() { for n in 1 2 3; do "$@" && return 0; echo "重試 $n"; done; return 1; }
declare -A FS=([newyear]=city_night [lunar]=drive_dusk [yuanxiao]=hills_night [mazu]=sea_dusk [duanwu]=sea_day [qixi]=isles_night [zhongyuan]=sea_night [zhongqiu]=palms_night [guoqing]=road_night [xmas]=palms_night)
if [ $K = fst ]; then IFS=_ read s t <<< "${FS[$A]}"; o=/tmp/o/$s-$t-$B-$A; mkdir -p $o   # fst_<節慶>_<構圖>：首頁那張
  try env FEST=$A SC=$s TOD=$t FMT=$B SPP=38 RESUME=1 OUT=$o python $H/scene.py | grep -E 'RENDER|Error'; test -f $o/info.json
  python - $o <<'P'
import sys, os; o = sys.argv[1]; sys.path.insert(0, 'tools/real-art/blender'); sys.argv = ['x', '/tmp/o', os.getcwd()]; import season; season.fest(o)
P
  git status --short -uall assets | awk '{print $2}' | xargs -I{} cp {} farm-out/; ls -la farm-out; exit 0
fi
if [ $K = fv ]; then IFS=_ read s _ <<< "${FS[$A]}"; for t in day dusk night; do for w in '' -rain; do [ "$s$t$w" = "${FS[$A]/_/}" ] && continue   # fv_<節慶>_<構圖>：首頁那張，其他時段與下雨五張
  o=/tmp/o/$s-$t-$B$w-$A; mkdir -p $o; X=; [ -n "$w" ] && X="WX=rain CWX=cloud"; try env $X FEST=$A SC=$s TOD=$t FMT=$B SPP=34 RESUME=1 OUT=$o python $H/scene.py | grep -E 'RENDER|Error'; test -f $o/info.json
  python - $o <<'P'
import sys, os; o = sys.argv[1]; sys.path.insert(0, 'tools/real-art/blender'); sys.argv = ['x', '/tmp/o', os.getcwd()]; import season; season.fest(o)
P
  done; done; git status --short -uall assets | awk '{print $2}' | xargs -I{} cp {} farm-out/; ls -la farm-out; exit 0
fi
if [ $K = live ]; then IFS=_ read s t f n <<< "${1#live_}"; export SC=$s TOD=$t FMT=$f SPP=14; o=/tmp/o; mkdir -p $o   # live_<區>_<時段>_<構圖>_<第幾段>：會動的首頁影片，一段 44 格
  try env FROM=$((n * 44)) TO=$((n * 44 + 44 < 216 ? n * 44 + 44 : 216)) OUT=$o python $H/live.py | grep -E 'RENDER|Error'; for x in $o/[0-9]*.png; do ffmpeg -y -loglevel error -i $x -q:v 1 -pix_fmt yuvj444p farm-out/live-$s-$t-$f-$(basename $x .png).jpg; done; ls farm-out | wc -l; exit 0
fi
if [ $K = area ]; then bash $H/area_all.sh $A /tmp/o; test $(git status --short -uall assets | grep -c "$A-") -ge 30; git status --short -uall assets | awk '{print $2}' | xargs -I{} cp {} farm-out/; ls -la farm-out; exit 0; fi   # area_<區>：那一區全部的圖
if [ $K = gale ]; then export WX=gale CWX=cloud SC=$A FMT=$B; R=$PWD; mkdir -p /tmp/o/mask/$A-$B   # gale_<場景>_<構圖>：颱風天三個時段＋遮罩
  for y in mask fg; do try env TOD=day ONLY=$y OUT=/tmp/o/mask/$A-$B python $H/scene.py | grep -E 'RENDER|Error'; done
  for t in day dusk night; do o=/tmp/o/out/$A-$t-$B-gale; mkdir -p $o; try env TOD=$t SPP=34 RESUME=1 OUT=$o python $H/scene.py | grep -E 'RENDER|Error'; test -f $o/info.json; done
  python $H/season.py /tmp/o $R gale; git status --short -uall assets | awk '{print $2}' | xargs -I{} cp {} farm-out/; ls -la farm-out; exit 0
fi
if [ $K = ffly ]; then export FEST=$A; IFS=_ read s t <<< "${FS[$A]}"; C=$B; B=$t; A=$s; K=fly; fi   # ffly_<節慶>_<構圖>：那支影片
IFS=_ read K1 A1 B1 C1 D1 <<< "$1"
if [ $K = v ]; then K=fly; A=$A1; B=$B1; C=$C1; for x in ${D1//-/ }; do [ $x = rain ] && export WX=rain CWX=cloud || export FEST=$x; done; fi   # v_<場景>_<時段>_<構圖>_<rain|newyear|rain-newyear>
if [ $K = film ]; then export TOD=$B; [ $C = rain ] && export WX=rain CWX=cloud; o=/tmp/o; mkdir -p $o   # film_<booked|load>_<時段>_<rain|dry>
  if [ $A = load ]; then G="SIZE=1280x144 FRAMES=72 SPP=36"; R=22; else G="SIZE=1120x560 FRAMES=100 SPP=20"; R=24; fi
  try env SHOT=$A $G OUT=$o python $H/film.py | grep -E 'RENDER|Error'; n=$A-$TOD${WX:+-rain}; python $H/clip.py $o farm-out/$n.mp4 farm-out/$n.webp $R; ls -la farm-out; exit 0
fi
if [ $K = dv ]; then export TOD=$A; [ $B = rain ] && export WX=rain CWX=cloud; F=${C%%_*}; n=${C##*_}; o=/tmp/o; mkdir -p $o; [ $F = m ] && S=640x1388 || S=1280x720   # dv_<時段>_<rain|dry>_<構圖>_<第幾段>
  try env FMT=$F SIZE=$S FROM=$((n * 39)) TO=$((n * 39 + 39)) SPP=14 OUT=$o python $H/deal.py | grep -E 'RENDER|Error'; python $H/deal.py post $o /tmp/p
  for f in /tmp/p/*.png; do ffmpeg -y -loglevel error -i $f -q:v 1 farm-out/deal-$A-$B-$F-$(basename $f .png).jpg; done
elif [ $K = deal ]; then o=/tmp/o; mkdir -p $o; [ $A = m ] && S=640x1388 || S=1280x720   # deal_<m|d>_<第幾段，0～3>
  try env FMT=$A SIZE=$S FROM=$((B * 39)) TO=$((B * 39 + 39)) SPP=28 OUT=$o python $H/deal.py | grep -E 'RENDER|Error'; python $H/deal.py post $o /tmp/p
  for f in /tmp/p/*.png; do ffmpeg -y -loglevel error -i $f -q:v 1 farm-out/deal-$A-$(basename $f .png).jpg; done
elif [ $K = rain ]; then for t in day dusk night; do o=/tmp/o/$A-$t-$B-rain; mkdir -p $o
  try env WX=rain CWX=cloud SC=$A TOD=$t FMT=$B SPP=34 RESUME=1 OUT=$o python $H/scene.py | grep -E 'RENDER|Error' ; test -f $o/info.json
  python - $o <<'P'
import sys, os; o = sys.argv[1]; sys.path.insert(0, 'tools/real-art/blender'); sys.argv = ['x', '/tmp/o', os.getcwd()]; import season; season.rain(o)
P
  done; git status --short -uall assets | awk '{print $2}' | xargs -I{} cp {} farm-out/
else
  if [ $K = look ]; then T="day dusk night"; F=$B; else T=$B; F=$C; fi; [ $F = m ] && S=640x1388 || S=1280x720
  for t in $T; do X=${WX:+-rain}${FEST:+-$FEST}; o=/tmp/o/$A-$t-$F; mkdir -p $o /tmp/p/$A-$t-$F
    if [ $K = look ]; then [ $F = m ] && S=240x520 || S=480x270; export STEP=6 SPP=6; else export SPP=10; fi; export SC=$A; [ $A = isles ] && export KEEP='[[-9.3,32.7,12.3],[17.4,45.7,14.5],[3.7,15.7,11.3]]' || true
    case $A in palms|drive|road) export PATH3=140,-45,-50 CS=.3;; esac
    try env SC=$A TOD=$t FMT=$F SIZE=$S FRAMES=${FR:-72} OUT=$o python $H/intro.py | grep -E 'RENDER|Error'
    SC=$A TOD=$t python $H/intro_post.py $o /tmp/p/$A-$t-$F $t; cp $o/cam.json farm-out/cam-$A-$t-$F$X.json
    if [ $K = look ]; then python - $A-$t-$F <<'P'
import sys, glob; from PIL import Image; k = sys.argv[1]; P = sorted(glob.glob(f'/tmp/p/{k}/*.png')); m = [Image.open(p).convert('RGB') for p in P]; w, h = m[0].size; n = 12 if h > w else 6; o = Image.new('RGB', (w * n, h * -(-len(m) // n))); [o.paste(x, (i % n * w, i // n * h)) for i, x in enumerate(m)]; o.save(f'farm-out/look-{k}.jpg', quality=88)
P
    else ffmpeg -y -loglevel error -framerate 24 -i /tmp/p/$A-$t-$F/%04d.png -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart farm-out/fly-$A-$t-$F$X.mp4; fi
  done
fi; ls -la farm-out
