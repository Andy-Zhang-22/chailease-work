#!/bin/bash
# 健保新成立投保單位：在使用者的 Mac 上抓（版本 544）——Actions 抓不到時的備援。
# 2026/12/10～11 GitHub Actions 連健保署下載網址（info.nhi.gov.tw）連四次都被對方斷線（ECONNRESET），10/12 也發生過一次。
# 使用者 2026/12/11「好，你重試看看」→ 重試還是斷線，比照登記清冊／工廠清冊改由 Mac 抓（台灣網路）。
#   每月 10 日起：leads/nhi/index.json 這個月還沒更新（Actions 沒抓成）→ node tools/fetch-nhi.mjs → 推上分支
#   → Actions「每月健保新投保單位」被這次推送叫起來（push paths: leads/nhi/nhi.csv），不重抓、只補資本額與成立日。
# 由 tools/pcc-daily.sh 開頭順便叫（launchd 每半小時），也可以自己單獨跑。
#   - 這個月已經有了（Actions 或之前抓的）就不抓；沒成功一天最多試 3 次、間隔 2 小時。記錄在 ~/Library/Logs/chailease-work/nhi.log。
#   - 出錯不影響叫它的那支。
# 用法：bash tools/nhi-monthly.sh            加 --force 不管日期、這個月有沒有，現在就抓
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # launchd 叫起來時 PATH 很短
FORCE=0; [ "${1:-}" = "--force" ] && FORCE=1
STAMP_DIR="${CHAILEASE_STAMP_DIR:-$HOME/Library/Application Support/chailease-work}"
LOG_DIR="${CHAILEASE_LOG_DIR:-$HOME/Library/Logs/chailease-work}"
mkdir -p "$STAMP_DIR" "$LOG_DIR"
TRIES="$STAMP_DIR/nhi-tries.txt"   # 「日期 次數 上次時間(epoch)」
LOG="$LOG_DIR/nhi.log"
TODAY="$(date +%Y-%m-%d)"; MONTH="$(date +%Y-%m)"; NOW="$(date +%s)"
note() { echo "$1"; echo "$(date '+%Y-%m-%d %H:%M') $1" >> "$LOG"; }
have_month() { node -e 'try{const j=JSON.parse(require("fs").readFileSync("leads/nhi/index.json","utf8"));const d=new Date(Date.parse(j.generatedAt)+8*3600e3);process.exit(d.toISOString().slice(0,7)===process.argv[1]?0:1)}catch(e){process.exit(1)}' "$MONTH"; }

if [ "$FORCE" = 0 ]; then
  [ "$(date +%-d)" -lt 10 ] && { echo '健保新投保單位：每月 10 日起才抓'; exit 0; }
  if [ -f "$TRIES" ]; then
    read -r d n last < "$TRIES" || true
    if [ "${d:-}" = "$TODAY" ]; then
      [ "${n:-0}" -ge 3 ] && { echo '健保新投保單位：今天試過 3 次了，明天再試'; exit 0; }
      [ $((NOW - ${last:-0})) -lt 7200 ] && { echo '健保新投保單位：兩小時內試過，晚點再試'; exit 0; }
    fi
  fi
fi
for i in $(seq 1 12); do
  if curl -s -m 5 -o /dev/null https://github.com 2>/dev/null; then break; fi
  [ "$i" = 12 ] && { echo '網路還沒通，這次先不抓（之後會再試）'; exit 0; }
  sleep 10
done
command -v node >/dev/null || { note '健保新投保單位：找不到 Node.js，請先安裝'; exit 1; }
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git pull --rebase --autostash -q origin "$BRANCH" || { note '健保新投保單位：git pull 失敗（網路或登入問題）'; exit 1; }
if [ "$FORCE" = 0 ] && have_month; then echo "健保新投保單位：這個月（$MONTH）的已經有了"; exit 0; fi
if [ -f "$TRIES" ] && read -r d n last < "$TRIES" && [ "$d" = "$TODAY" ]; then echo "$TODAY $((n + 1)) $NOW" > "$TRIES"; else echo "$TODAY 1 $NOW" > "$TRIES"; fi
if ! node tools/fetch-nhi.mjs --cities 新北市,臺北市 --months 6; then git checkout -q -- leads/nhi; note '健保新投保單位：下載或轉檔失敗，之後再試'; exit 1; fi
git add leads/nhi
if git diff --cached --quiet; then note '健保新投保單位：跟上次一樣，不用推'; exit 0; fi
git commit -q -m "剛開始請人名單：$TODAY（Mac）"
git push -q origin "HEAD:$BRANCH" || { note '健保新投保單位：git push 失敗（多半是網路或登入）'; exit 1; }
note "健保新投保單位：抓好、推上 $BRANCH 了（Actions 會接著補資本額）"
