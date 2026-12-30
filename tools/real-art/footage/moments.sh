#!/bin/bash
# 成交（熱氣球、煙火）、約到拜訪（海邊開車）、名單載入（同一台車的細長條）：全部是真的實拍。moments.sh 來源資料夾 輸出資料夾
set -e; S=$1; O=$2; RAIN=${RAIN:-/tmp/cg/px/rain.mkv}
DAY="eq=saturation=1.12:gamma=1.08"; DUSK="eq=saturation=1.15:gamma=.98,colorbalance=rs=.10:gs=.01:bs=-.10:rm=.13:gm=.01:bm=-.12:rh=.08:bh=-.10"; WETD="eq=saturation=.55:brightness=-.05:contrast=.9"; WETK="eq=saturation=.6:brightness=-.10:contrast=.88,colorbalance=rm=.03:bm=.03"; NIGHT="colorchannelmixer=rr=.36:gg=.46:bb=.72,eq=saturation=.6:gamma=.72:brightness=-.03"
# cut 來源 開始 速度 寬 高 裁切x(0-1) 調色 秒數 輸出 [rain濃度] [loop]
cut() { local P="${PRE:+$PRE,}" L="format=yuv420p" n=$(echo "$8*24/1" | bc) V="setpts=(PTS-STARTPTS)/$3,fps=24,scale=$4:$5:force_original_aspect_ratio=increase:flags=lanczos,crop=$4:$5:(iw-ow)*$6:(ih-oh)*${CY:-.5},$7"
  [ "${11}" = loop ] && L="split[a][b];[b]trim=0:0.5,setpts=PTS-STARTPTS[h];[a]trim=0.5:$(echo "$8+.5"|bc|sed "s/^\./0./"),setpts=PTS-STARTPTS[m];[m][h]xfade=transition=fade:duration=0.5:offset=$(echo "$8-.5"|bc|sed "s/^\./0./"),format=yuv420p"
  local E="-frames:v $n -an -c:v libx264 -profile:v high -preset slow -crf ${CRF:-27} -maxrate ${MAX:-2600k} -bufsize 5200k -pix_fmt yuv420p -movflags +faststart"
  if [ "${10:-0}" = 0 ]; then ffmpeg -v error -y -ss $2 -i $1 -filter_complex "[0:v]$P$V,$L[v]" -map '[v]' $E $O/$9.mp4
  else ffmpeg -v error -y -ss $2 -i $1 -stream_loop -1 -i $RAIN -filter_complex "[0:v]$P$V,format=gbrp[b];[1:v]fps=24,scale=$4:$5:force_original_aspect_ratio=increase,crop=$4:$5,format=gbrp,colorchannelmixer=rr=${10}:gg=${10}:bb=${10}[r];[b][r]blend=all_mode=screen:shortest=1,$L[v]" -map '[v]' $E $O/$9.mp4; fi
  ffmpeg -v error -y -ss ${STILL:-0} -i $O/$9.mp4 -frames:v 1 -c:v libwebp -quality 82 $O/$9.webp; }
B=$S/9917894.mp4; export STILL=3
cut $B 22 1 1280 720 .5 "$DAY" 6.5 deal-day-d;  cut $B 26.5 1 1280 720 .5 "$DUSK" 6.5 deal-dusk-d
cut $B 22 1 1280 720 .5 "$WETD" 6.5 deal-day-rain-d .4;  cut $B 26.5 1 1280 720 .5 "$WETK" 6.5 deal-dusk-rain-d .4
cut $B 22 1 640 1388 .36 "$DAY" 6.5 deal-day-m;  cut $B 26.5 1 640 1388 .72 "$DUSK" 6.5 deal-dusk-m
cut $B 22 1 640 1388 .36 "$WETD" 6.5 deal-day-rain-m .4;  cut $B 26.5 1 640 1388 .72 "$WETK" 6.5 deal-dusk-rain-m .4
cut $S/6011446.mp4 4.2 1 1280 720 .5 "eq=saturation=1.1:gamma=1.1" 6.5 deal-d;  cut $S/6011446.mp4 4.2 1 1280 720 .5 "eq=saturation=.95:gamma=1.05" 6.5 deal-night-rain-d .32
cut $S/11065777.mp4 13 1 640 1388 .5 "eq=saturation=1.1:gamma=1.1" 6.5 deal-m;  cut $S/11065777.mp4 13 1 640 1388 .5 "eq=saturation=.95:gamma=1.05" 6.5 deal-night-rain-m .32
C=$S/5418130.mp4; N=$S/32412192.mp4
cut $C 0 1.2 1120 560 .5 "$DAY" 4.16667 booked-day;  cut $C 0 1.2 1120 560 .5 "$DUSK" 4.16667 booked-dusk;  cut $C 0 1.2 1120 560 .5 "$WETD" 4.16667 booked-day-rain .4;  cut $C 0 1.2 1120 560 .5 "$WETK" 4.16667 booked-dusk-rain .4
cut $N 4 1.4 1120 560 .5 "eq=gamma=1.15:saturation=1.1" 4.16667 booked-night;  cut $N 4 1.4 1120 560 .5 "eq=gamma=1.05:saturation=.95" 4.16667 booked-night-rain .32
# 細長條：裁切框跟著車走，車一直在中間，頭尾接起來看不出來
export CY=.5 STILL=0 PRE="crop=2100:236:'2560*if(lt(t,.6),.58-.10*t,if(lt(t,1.8),.52-.0417*(t-.6),.47-.0455*(t-1.8)))-1050':'866+min(max(0,(t-2.2)*45),50)'"
cut $C 1.7 1.2 1280 144 .5 "$DAY" 3 load-day 0 loop; cut $C 1.7 1.2 1280 144 .5 "$DUSK" 3 load-dusk 0 loop; cut $C 1.7 1.2 1280 144 .5 "$WETD" 3 load-day-rain .4 loop; cut $C 1.7 1.2 1280 144 .5 "$WETK" 3 load-dusk-rain .4 loop
unset PRE; export CY=.42; cut $N 4 1.4 1280 144 .5 "eq=gamma=1.15:saturation=1.1" 3 load-night 0 loop; cut $N 4 1.4 1280 144 .5 "eq=gamma=1.05:saturation=.95" 3 load-night-rain .32 loop
