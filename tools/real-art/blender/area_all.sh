# 一區全部的圖：bash area_all.sh <場景> <輸出資料夾> [時段] [構圖] → build_web.py、season.py 直接放進網站的 assets/img/real/cg
set -eo pipefail; H=$(dirname "$(readlink -f "$0")"); R=$(readlink -f $H/../../..); s=$1; O=$2; T=${3:-day dusk night}; F=${4:-m d w}; P=${PY:-python}; export SC=$s NOPH=1; mkdir -p $O/fg
try() { for n in 1 2 3; do "$@" && return 0; echo "重試 $n"; done; return 1; }
for f in $F; do o=$O/fgt/$s-$f; mkdir -p $o; try env ONLY=fg TOD=day FMT=$f OUT=$o $P $H/scene.py 2>&1 | grep -E 'RENDER|[A-Za-z]Error'; cp $o/fg.png $O/fg/$s-$f.png; cp $o/geom.json $O/fg/$s-$f.json
  for t in $T; do for w in "" -rain; do o=$O/out/$s-$t-$f$w; mkdir -p $o; X=; [ -n "$w" ] && X="WX=rain CWX=cloud"; try env $X TOD=$t FMT=$f SPP=${SPP:-34} RESUME=1 OUT=$o $P $H/scene.py 2>&1 | grep -E 'RENDER|[A-Za-z]Error'; test -f $o/info.json; done; done; done
mkdir -p $O/dry; ln -sfn $(readlink -f $O/fg) $O/dry/fg; mkdir -p $O/dry/out; for d in $O/out/$s-*; do case $d in *-rain) ;; *) ln -sfn $(readlink -f $d) $O/dry/out/$(basename $d);; esac; done
$P $H/build_web.py $O/dry $R/assets/img/real/cg; $P -c "
import sys, glob; sys.path.insert(0, '$H'); sys.argv = ['x', '$O', '$R']; import season; [season.rain(p) for p in sorted(glob.glob('$O/out/$s-*-rain'))]"
