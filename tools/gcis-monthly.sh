#!/bin/bash
# 公司／商業每月設立、變更登記清冊：在使用者的 Mac 上下載（版本 516）——跟公司電腦的 tools/gcis-monthly.ps1 做一樣的事，兩邊誰先抓到都可以。
# 經濟部的清冊網站（serv.gcis.nat.gov.tw）2026/12 起擋 GitHub Actions（403，國外主機），台灣網路抓得到。
# 使用者 2026/12/07：「登記清冊請改自動抓」「或是改用mac抓」——公司電腦要等登入才跑，Mac 多一條路，不用人動手。
#   每月 6 日起（清冊約每月 5 日產製）：node tools/fetch-leads.mjs --download-only 只下載 PDF（公司、商業各一份資料夾）
#   → 用暫存的 git index 把 PDF 做成一個 commit，推到 inbox/gcis-<期別> 分支（不動工作目錄、也不進主分支的歷史）
#   → GitHub Actions「收公司電腦下載的清冊」（inbox-gcis.yml）解析成 CSV 寫進 leads/、刪掉 inbox 分支、接著補成立年。
# 由 tools/pcc-daily.sh 開頭順便叫（launchd 每半小時叫一次 pcc-daily.sh，見 tools/mac-schedule.sh），也可以自己單獨跑。
#   - 先 git pull 再看 leads/index.json：已經有查詢頁上最新那一期就不推（公司電腦先推了也一樣）。
#   - 這個月該有的期別（上個月）已經在 leads/ 了，當月就不再連政府網站；沒有的話一天最多試 3 次（間隔 2 小時），記錄在 ~/Library/Logs/chailease-work/gcis.log。
#   - 出錯不影響叫它的那支。
# 用法：bash tools/gcis-monthly.sh            加 --force 不管日期、今天試過沒，現在就抓
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # launchd 叫起來時 PATH 很短
FORCE=0; [ "${1:-}" = "--force" ] && FORCE=1
STAMP_DIR="${CHAILEASE_STAMP_DIR:-$HOME/Library/Application Support/chailease-work}"
LOG_DIR="${CHAILEASE_LOG_DIR:-$HOME/Library/Logs/chailease-work}"
mkdir -p "$STAMP_DIR" "$LOG_DIR"
TRIES="$STAMP_DIR/gcis-tries.txt"      # 「日期 次數 上次時間(epoch)」
DONE="$STAMP_DIR/gcis-done.txt"        # 這個月已經有了（YYYY-MM）
LOG="$LOG_DIR/gcis.log"
TODAY="$(date +%Y-%m-%d)"; MONTH="$(date +%Y-%m)"; NOW="$(date +%s)"
# 這個月該有的期別＝上個月（民國年＋月，例如 2026/12 → 11511）；查詢頁還是舊的那期時不算「這個月有了」，之後再試
Y="$(date +%Y)"; M="$((10#$(date +%m)))"
if [ "$M" = 1 ]; then WANT="$(printf '%d12' $((Y - 1912)))"; else WANT="$(printf '%d%02d' $((Y - 1911)) $((M - 1)))"; fi
note() { echo "$1"; echo "$(date '+%Y-%m-%d %H:%M') $1" >> "$LOG"; }

if [ "$FORCE" = 0 ]; then
  [ "$(date +%-d)" -lt 6 ] && { echo '登記清冊：每月 6 日起才抓'; exit 0; }
  [ -f "$DONE" ] && [ "$(tr -d '[:space:]' < "$DONE")" = "$MONTH" ] && { echo "登記清冊：這個月（$MONTH）的已經有了"; exit 0; }
  if [ -f "$TRIES" ]; then
    read -r d n last < "$TRIES" || true
    if [ "${d:-}" = "$TODAY" ]; then
      [ "${n:-0}" -ge 3 ] && { echo '登記清冊：今天試過 3 次了，明天再試'; exit 0; }
      [ $((NOW - ${last:-0})) -lt 7200 ] && { echo '登記清冊：兩小時內試過，晚點再試'; exit 0; }
    fi
  fi
fi
for i in $(seq 1 12); do
  if curl -s -m 5 -o /dev/null https://github.com 2>/dev/null; then break; fi
  [ "$i" = 12 ] && { echo '網路還沒通，這次先不抓（之後會再試）'; exit 0; }
  sleep 10
done
command -v node >/dev/null || { note '登記清冊：找不到 Node.js，請先安裝（brew install node）'; exit 1; }
# 記一次嘗試
if [ -f "$TRIES" ] && read -r d n last < "$TRIES" && [ "$d" = "$TODAY" ]; then echo "$TODAY $((n + 1)) $NOW" > "$TRIES"; else echo "$TODAY 1 $NOW" > "$TRIES"; fi

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git pull --rebase --autostash -q origin "$BRANCH" || { note '登記清冊：git pull 失敗（網路或登入問題）'; exit 1; }
export CHAILEASE_FETCH_VIA=curl   # 用系統的 curl 下載，跟公司電腦同一條路

have() {   # $1 index.json，$2 期別：已經有了回 0
  node -e 'const fs=require("fs");try{const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));process.exit(j.periods&&j.periods[process.argv[2]]?0:1)}catch(e){process.exit(1)}' "$1" "$2"
}
WORK="${TMPDIR:-/tmp}/chailease-gcis"
rm -rf "$WORK"; mkdir -p "$WORK"
GOT=(); HAVE_ALL=1   # HAVE_ALL：兩種都已經有「這個月該有的期別」
for spec in "cmpy|leads/index.json|" "bms|leads/biz/monthly/index.json|新北市,臺北市"; do
  IFS='|' read -r kind index cities <<< "$spec"
  out="$WORK/$kind"
  args=(tools/fetch-leads.mjs --kind "$kind" --download-only "$out")
  [ -n "$cities" ] && args+=(--cities "$cities")
  if ! node "${args[@]}"; then note "登記清冊（$kind）：下載失敗，之後再試"; HAVE_ALL=0; continue; fi
  period="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).period)' "$out/manifest.json")"
  [ "$period" \< "$WANT" ] && HAVE_ALL=0   # 查詢頁還沒出新的一期
  if have "$index" "$period"; then echo "登記清冊（$kind）：$period 已經有了"; rm -rf "$out"; continue; fi
  GOT+=("$kind|$period|$out")
done
if [ "${#GOT[@]}" = 0 ]; then
  [ "$HAVE_ALL" = 1 ] && echo "$MONTH" > "$DONE"   # 推上去的那次不記，等 Actions 收進 leads/、下次 pull 看到了才記
  note '登記清冊：沒有新的期別要推'; exit 0
fi

# 用暫存的 index 做 commit：工作目錄、目前分支都不動
PERIOD=""; MSG_PARTS=()
export GIT_INDEX_FILE="$WORK/index"
git read-tree HEAD
for g in "${GOT[@]}"; do
  IFS='|' read -r kind period dir <<< "$g"
  [[ "$period" > "$PERIOD" ]] && PERIOD="$period"
  MSG_PARTS+=("$kind $period")
  for f in "$dir"/*; do
    [ -f "$f" ] || continue
    h="$(git hash-object -w -- "$f")"
    git update-index --add --cacheinfo "100644,$h,inbox/$kind/$(basename "$f")"
  done
done
TREE="$(git write-tree)"
unset GIT_INDEX_FILE
# 上次推的（或公司電腦推的）還沒被 Actions 收走，不要再推一次；失敗的話看 Actions「收公司電腦下載的清冊」
if git ls-remote --exit-code -q origin "refs/heads/inbox/gcis-$PERIOD" >/dev/null 2>&1; then
  note "登記清冊：inbox/gcis-$PERIOD 還在（上次推的還沒收完），這次不推"; exit 0
fi
JOINED="$(printf '%s、' "${MSG_PARTS[@]}")"
MSG="登記清冊 PDF：${JOINED%、}（Mac）"
COMMIT="$(git commit-tree "$TREE" -p HEAD -m "$MSG")"
git push -q origin "$COMMIT:refs/heads/inbox/gcis-$PERIOD" || { note '登記清冊：git push 失敗（多半是網路或登入）'; exit 1; }
rm -rf "$WORK"
note "登記清冊：$MSG 推上去了（Actions 會解析進 leads/）"
