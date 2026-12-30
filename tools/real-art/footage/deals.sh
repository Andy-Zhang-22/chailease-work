#!/bin/bash
# 成交、國慶：真的臺北 101（夜景、白天、夕陽、陰天）加上真的煙火、真的彩帶，compose.py 合成。deals.sh 來源資料夾 輸出資料夾（RAIN 的雨先用 rain.py 做好放在 compose.py 讀的位置）
set -e; X=$(cd "$(dirname "$0")" && pwd)/compose.py; P=$1; S6=$P/6011446.mp4; CF=$P/32272235.mp4; cd "$2"
D="spots=.22,.36,.62,0,0;.80,.32,.56,-4.4,1"; M="spots=.24,.26,1.35,0,0;.86,.40,1.2,-4.4,1"; WN="grade=eq=saturation=.88:gamma=1.03"
W1="eq=saturation=.7:brightness=-.03:contrast=.94"
cat <<L | xargs -P4 -d '\n' -I{} bash -c 'python3 {} </dev/null'
$X fire $P/6528707.mp4 12 .5 $S6 14.6 deal-d.mp4 1280 720 6.5 "$D"
$X fire $P/6528707.mp4 12 .5 $S6 14.6 deal-m.mp4 640 1388 6.5 cx=.485 "$M"
$X fire $P/6528707.mp4 12 .5 $S6 14.6 deal-night-rain-d.mp4 1280 720 6.5 "$D" rain=.38 "$WN"
$X fire $P/6528707.mp4 12 .5 $S6 14.6 deal-night-rain-m.mp4 640 1388 6.5 cx=.485 "$M" rain=.38 "$WN"
$X fire $P/6528707.mp4 10.8 .5 $S6 11.6 r-f-guoqing-night.mp4 1600 900 10 loop=1 "spots=.22,.36,.62,0,0;.80,.32,.56,-4.4,1" max=1300 crf=28
$X fire $P/6528707.mp4 10.8 .5 $S6 11.6 r-f-guoqing-night-rain.mp4 1600 900 10 loop=1 "spots=.22,.36,.62,0,0;.80,.32,.56,-4.4,1" max=1300 crf=28 rain=.38 "$WN"
$X paper $P/28405639.mp4 1 .6 $CF .3 deal-day-d.mp4 1280 720 6.5 "grade=eq=saturation=1.08"
$X paper $P/28405639.mp4 1 .6 $CF .3 deal-day-m.mp4 640 1388 6.5 cx=.5 "grade=eq=saturation=1.08"
$X paper $P/8669846.mp4 2 .8 $CF .3 deal-dusk-d.mp4 1280 720 6.5
$X paper $P/8669846.mp4 2 .8 $CF .3 deal-dusk-m.mp4 640 1388 6.5 cx=.62
$X paper $P/32341290.mp4 2 1 $CF .3 deal-day-rain-d.mp4 1280 720 6.5 rain=.42 "grade=$W1"
$X paper $P/32341290.mp4 2 1 $CF .3 deal-day-rain-m.mp4 640 1388 6.5 cx=.6 rain=.42 "grade=$W1"
$X paper $P/32343884.mp4 14 1 $CF .3 deal-dusk-rain-d.mp4 1280 720 6.5 rain=.42 "grade=$W1"
$X paper $P/32343884.mp4 14 1 $CF .3 deal-dusk-rain-m.mp4 640 1388 6.5 cx=.4 rain=.42 "grade=$W1"
L

