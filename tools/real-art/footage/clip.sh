#!/bin/bash
# 真的實拍影片 → 網站用的 10 秒循環：clip.sh 來源.mp4 開始秒 輸出名 day|dusk|night [調色] [速度]
# 尾巴 1 秒跟開頭疊接，一直播看不出頭尾；另外做一支下雨版（變陰、變霧、疊 rain.py 的雨）。MODE=dry 只做晴的、MODE=wet 只做雨的（檔名就是輸出名）。
set -e; S=$1; A=$2; O=$3; T=$4; G=${5:-null}; V=${6:-1}; D=$(cd "$(dirname "$0")"; pwd); OUT=${OUT:-.}; RAIN=${RAIN:-/tmp/cg/px/rain.mkv}; CRF=${CRF:-29}
LOOP="split[a][b];[b]trim=0:1,setpts=PTS-STARTPTS[h];[a]trim=1:11,setpts=PTS-STARTPTS[m];[m][h]xfade=transition=fade:duration=1:offset=9,format=yuv420p"
base() { echo "[0:v]setpts=(PTS-STARTPTS)/$V,fps=24,scale=1600:900:force_original_aspect_ratio=increase:flags=lanczos,crop=1600:900,${1},trim=0:11,$LOOP"; }
enc() { echo "-frames:v 240 -an -c:v libx264 -profile:v high -preset slow -crf $CRF -maxrate 1150k -bufsize 2300k -pix_fmt yuv420p -movflags +faststart"; }
SEC=$(echo "11*$V+0.5" | bc)
MODE=${MODE:-both}; R=$O-rain; [ $MODE = wet ] && R=$O
[ $MODE = wet ] || ffmpeg -v error -y -ss $A -t $SEC -i $S -filter_complex "$(base "$G")[v]" -map '[v]' $(enc) $OUT/$O.mp4
case $T in day) W="eq=saturation=.62:brightness=-.05:contrast=.90:gamma=.95,colorbalance=rm=-.03:bm=.03"; Z=0x9aa4ab@0.16;; dusk) W="eq=saturation=.50:brightness=-.09:contrast=.88:gamma=.90,colorbalance=rm=-.04:bm=.04"; Z=0x6e7682@0.18;; *) W="eq=saturation=.80:brightness=-.01:contrast=.94,colorbalance=bm=.02"; Z=0x2a3038@0.16;; esac
[ $MODE = dry ] || ffmpeg -v error -y -ss $A -t $SEC -i $S -i $RAIN -filter_complex "$(base "$G"),$W,drawbox=c=$Z:t=fill,gblur=sigma=.6,format=gbrp[b];[1:v]format=gbrp,colorchannelmixer=rr=${RA:-.55}:gg=${RA:-.55}:bb=${RA:-.55}[r];[b][r]blend=all_mode=screen,format=yuv420p[v]" -map '[v]' $(enc) $OUT/$R.mp4
for f in $([ $MODE = wet ] || echo $O) $([ $MODE = dry ] || echo $R); do ffmpeg -v error -y -i $OUT/$f.mp4 -frames:v 1 -c:v libwebp -quality 80 $OUT/$f.webp; done
