# 跨年晚上（版本 760）：真的臺北 101 夜景＋真的煙火疊起來，2027 是加上去的無人機燈點。
# 來源（Pexels，免標示）：28405639 象山看 101（寬）、6528707（手機）、煙火 6011446。P＝下載資料夾。
X=$(dirname "$0")/compose.py; P=${P:-/tmp/px}; S6=$P/6011446.mp4
WD="cy=.452 land=.085,.05,.80 cloud=.5 dim=.92 loop=1 still=3 max=2200"; G="grade=eq=gamma=.9:saturation=1.05"; GR="grade=eq=gamma=.92:saturation=.9"
cat <<L | xargs -P4 -d '\n' -I{} bash -c 'python3 {} </dev/null'
$X fire $P/28405639.mp4 22.2 .18 $S6 11.6 ny-night-w.mp4 2160 506 8 $WD $G "spots=.25,.42,.24,0,0;.50,.30,.30,-2.2,0;.71,.40,.24,-4.4,1" drone=2027,.875,.27,.2
$X fire $P/28405639.mp4 22.2 .18 $S6 11.6 ny-night-w-rain.mp4 2160 506 8 $WD $GR "spots=.25,.42,.24,0,0;.50,.30,.30,-2.2,0;.71,.40,.24,-4.4,1" drone=2027,.875,.27,.2 rain=.36
$X fire $P/28405639.mp4 22.2 .18 $S6 11.6 ny-night-d.mp4 1600 500 8 ${WD/cy=.452/cy=.469} $G "spots=.22,.40,.30,0,0;.50,.30,.38,-2.2,0;.74,.38,.30,-4.4,1" drone=2027,.685,.15,.12
$X fire $P/28405639.mp4 22.2 .18 $S6 11.6 ny-night-d-rain.mp4 1600 500 8 ${WD/cy=.452/cy=.469} $GR "spots=.22,.40,.30,0,0;.50,.30,.38,-2.2,0;.74,.38,.30,-4.4,1" drone=2027,.685,.15,.12 rain=.36
$X fire $P/6528707.mp4 12.4 .45 $S6 14.6 ny-night-m.mp4 972 922 8 cx=.485 loop=1 still=3 max=2200 "spots=.20,.36,.74,0,0;.83,.42,.66,-4.4,1" drone=2027,.75,.2,.085
$X fire $P/6528707.mp4 12.4 .45 $S6 14.6 ny-night-m-rain.mp4 972 922 8 cx=.485 loop=1 still=3 max=2200 "spots=.20,.36,.74,0,0;.83,.42,.66,-4.4,1" drone=2027,.75,.2,.085 rain=.38 grade=eq=saturation=.88:gamma=1.03
L
