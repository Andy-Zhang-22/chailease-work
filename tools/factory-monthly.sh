#!/bin/bash
# 工廠清冊：在使用者的 Mac 上抓（版本 517）——跟公司電腦的 tools/factory-monthly.ps1 做一樣的事，兩邊誰先抓到都可以。
# 經濟部的下載網站擋 GitHub Actions（2026/12/05 起 403，國外主機），台灣網路抓得到。
# 使用者 2026/12/07：「工廠登記也改用mac抓」——公司電腦要登入才跑，Mac 多一條路。
#   每月 19 日起（清冊約每月 18 日更新）：curl 下載生產中工廠清冊 zip → node tools/fetch-factory.mjs --zip <檔> --registry-only
#   （轉成 leads/factory/registry.csv，不含負責人）→ 推上分支 → Actions「每月新設工廠」被觸發（monthly-factory.yml 的 push paths），重算新設工廠與剛買廠房。
# 由 tools/pcc-daily.sh 開頭順便叫（launchd 每半小時叫一次，見 tools/mac-schedule.sh），也可以自己單獨跑。
#   - 先 git pull：leads/factory/registry.json 已經是這個月該有的期別（上個月，例如 12 月要 11511）就不下載（公司電腦先推了也一樣）。
#   - 這個月抓成功過（手上已經是該有的期別）當月就不再抓；下載下來還是舊的那一期＝政府還沒更新，之後照樣再試；沒成功一天最多試 3 次、間隔 2 小時。記錄在 ~/Library/Logs/chailease-work/factory.log。
#   - 出錯不影響叫它的那支。
# 用法：bash tools/factory-monthly.sh            加 --force 不管日期、這個月抓過沒，現在就抓
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # launchd 叫起來時 PATH 很短
FORCE=0; [ "${1:-}" = "--force" ] && FORCE=1
STAMP_DIR="${CHAILEASE_STAMP_DIR:-$HOME/Library/Application Support/chailease-work}"
LOG_DIR="${CHAILEASE_LOG_DIR:-$HOME/Library/Logs/chailease-work}"
mkdir -p "$STAMP_DIR" "$LOG_DIR"
TRIES="$STAMP_DIR/factory-tries.txt"   # 「日期 次數 上次時間(epoch)」
DONE="$STAMP_DIR/factory-done.txt"     # 這個月已經有了（YYYY-MM）
LOG="$LOG_DIR/factory.log"
TODAY="$(date +%Y-%m-%d)"; MONTH="$(date +%Y-%m)"; NOW="$(date +%s)"
Y="$(date +%Y)"; M="$((10#$(date +%m)))"
if [ "$M" = 1 ]; then WANT="$(printf '%d12' $((Y - 1912)))"; else WANT="$(printf '%d%02d' $((Y - 1911)) $((M - 1)))"; fi
note() { echo "$1"; echo "$(date '+%Y-%m-%d %H:%M') $1" >> "$LOG"; }

if [ "$FORCE" = 0 ]; then
  [ "$(date +%-d)" -lt 19 ] && { echo '工廠清冊：每月 19 日起才抓'; exit 0; }
  # 「這個月抓過了」要手上的清冊真的是這個月該有的期別才算（2026/12/19：政府還沒放新的一期，下載到跟上次一樣就記成抓過，整個月不再試）
  LOCAL="$(sed -n 's/.*"period":"\([0-9]*\)".*/\1/p' leads/factory/registry.json 2>/dev/null | head -1)"
  [ -f "$DONE" ] && [ "$(tr -d '[:space:]' < "$DONE")" = "$MONTH" ] && [ -n "$LOCAL" ] && ! [ "$LOCAL" \< "$WANT" ] && { echo "工廠清冊：這個月（$MONTH）抓過了"; exit 0; }
  if [ -f "$TRIES" ]; then
    read -r d n last < "$TRIES" || true
    if [ "${d:-}" = "$TODAY" ]; then
      [ "${n:-0}" -ge 3 ] && { echo '工廠清冊：今天試過 3 次了，明天再試'; exit 0; }
      [ $((NOW - ${last:-0})) -lt 7200 ] && { echo '工廠清冊：兩小時內試過，晚點再試'; exit 0; }
    fi
  fi
fi
for i in $(seq 1 12); do
  if curl -s -m 5 -o /dev/null https://github.com 2>/dev/null; then break; fi
  [ "$i" = 12 ] && { echo '網路還沒通，這次先不抓（之後會再試）'; exit 0; }
  sleep 10
done
command -v node >/dev/null || { note '工廠清冊：找不到 Node.js，請先安裝（brew install node）'; exit 1; }
if [ -f "$TRIES" ] && read -r d n last < "$TRIES" && [ "$d" = "$TODAY" ]; then echo "$TODAY $((n + 1)) $NOW" > "$TRIES"; else echo "$TODAY 1 $NOW" > "$TRIES"; fi

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git pull --rebase --autostash -q origin "$BRANCH" || { note '工廠清冊：git pull 失敗（網路或登入問題）'; exit 1; }
HAVE="$(node -e 'try{console.log(JSON.parse(require("fs").readFileSync("leads/factory/registry.json","utf8")).period||"")}catch(e){console.log("")}')"
if [ "$FORCE" = 0 ] && [ -n "$HAVE" ] && ! [ "$HAVE" \< "$WANT" ]; then
  echo "$MONTH" > "$DONE"; note "工廠清冊：已經有 $HAVE 了（公司電腦或之前抓的），這個月不用抓"; exit 0
fi
# 下載網址照 data.gov.tw 6569 的索引 CSV（跟 fetch-factory.mjs、factory-monthly.ps1 一樣），拿不到用已知的網址
ZIP_URL='https://serv.gcis.nat.gov.tw/RDownLoad/Data/statistical/%E7%94%9F%E7%94%A2%E4%B8%AD%E5%B7%A5%E5%BB%A0%E6%B8%85%E5%86%8A.zip'
WORK="${TMPDIR:-/tmp}/chailease-factory"; rm -rf "$WORK"; mkdir -p "$WORK"
if curl -sSL --max-time 60 -A 'Mozilla/5.0' -o "$WORK/index.csv" 'https://www.ida.gov.tw/opendata/02/SDD6569.csv'; then
  u="$(grep -oE 'https?://[^[:space:],"]+\.zip' "$WORK/index.csv" | head -1 || true)"
  [ -n "$u" ] && ZIP_URL="$u"
fi
ZIP="$WORK/factory.zip"
if ! curl -sSL --fail --max-time 600 -A 'Mozilla/5.0' -o "$ZIP" "$ZIP_URL" || [ "$(wc -c < "$ZIP" 2>/dev/null || echo 0)" -lt 1000000 ]; then
  rm -rf "$WORK"; note '工廠清冊：下載失敗，之後再試'; exit 1
fi
node tools/fetch-factory.mjs --zip "$ZIP" --registry-only
RC=$?
rm -rf "$WORK"
if [ "$RC" != 0 ]; then git checkout -q -- leads/factory; note "工廠清冊：轉檔失敗（結束代碼 $RC），之後再試"; exit 1; fi
git add leads/factory/registry.csv leads/factory/registry.json
if git diff --cached --quiet; then
  if [ -n "$HAVE" ] && ! [ "$HAVE" \< "$WANT" ]; then echo "$MONTH" > "$DONE"; note '工廠清冊：跟上次一樣，不用推'; exit 0; fi
  note "工廠清冊：政府還沒放出 $WANT 這一期（下載到的還是 ${HAVE:-舊的}），之後再試"; exit 0
fi
git commit -q -m "工廠清冊：$TODAY（Mac）"
git push -q origin "HEAD:$BRANCH" || { note '工廠清冊：git push 失敗（多半是網路或登入）'; exit 1; }
echo "$MONTH" > "$DONE"
note "工廠清冊：抓好、推上 $BRANCH 了（Actions 會接著重算新設工廠與剛買廠房）"
