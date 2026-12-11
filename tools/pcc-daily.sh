#!/bin/bash
# 政府標案得標：在使用者的 Mac 上跑——抓前一天的決標公告（或指定日期），推上 GitHub 分支，之後 GitHub Actions 會接著補成立日與資本額、自動合併進 main。
# 版本 390 起多了「今天跑過就不重跑」（記在 ~/Library/Application Support/chailease-work/pcc-last.txt），
# 所以可以交給 launchd 排成「登入／喚醒就跑」（tools/mac-schedule.sh install）；公司電腦（pcc-daily.ps1）同時跑也不會重複（cases.csv 去重）。
# 版本 398：補好幾天時有一天 API 掛，成功的天照推（以前整批丟）；但這次不記「今天抓過」，排程半小時後會再試昨天。
# 版本 439：不給日期時從上次抓到的日期接著補到昨天（最多 7 天），週末沒開機漏掉的週一會自己補齊。
# 版本 444：同一時間只跑一支（mkdir 鎖），排程撞到手動跑或自己上一次還沒跑完時直接跳過。
# 用法：bash tools/pcc-daily.sh                    （補到昨天；今天跑過就不重跑）
#       bash tools/pcc-daily.sh --force           （今天跑過也再跑一次）
#       bash tools/pcc-daily.sh 20261023          （抓指定日期）
#       bash tools/pcc-daily.sh 20261023 3        （從那天往回抓 3 天）
# 第一次要先 git clone 這個 repo、設好推送的權限（README「版本 378」有步驟）。
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # launchd 叫起來時 PATH 很短
# 版本 516：順便叫公司／商業登記清冊（每月 6 日起，這個月的有了就不連；出錯不影響這支）
bash tools/gcis-monthly.sh || echo "登記清冊沒抓成（看 ~/Library/Logs/chailease-work/gcis.log）"
# 版本 517：工廠清冊也是（每月 19 日起，這個月的有了就不抓）
bash tools/factory-monthly.sh || echo "工廠清冊沒抓成（看 ~/Library/Logs/chailease-work/factory.log）"
# 版本 544：健保新投保單位也是（每月 10 日起，Actions 沒抓成才抓）
bash tools/nhi-monthly.sh || echo "健保新投保單位沒抓成（看 ~/Library/Logs/chailease-work/nhi.log）"
FORCE=0; ARGS=()
for a in "$@"; do case "$a" in --force) FORCE=1 ;; *) ARGS+=("$a") ;; esac; done
STAMP_DIR="${CHAILEASE_STAMP_DIR:-$HOME/Library/Application Support/chailease-work}"
STAMP="$STAMP_DIR/pcc-last.txt"
TODAY="$(date +%Y-%m-%d)"
if [ "$FORCE" = 0 ] && [ -f "$STAMP" ] && [ "$(tr -d '[:space:]' < "$STAMP")" = "$TODAY" ]; then
  echo "今天抓過了（$TODAY），不重跑；要重跑加 --force"; exit 0
fi
# 版本 444：同一時間只跑一支。launchd 每半小時叫一次，一次抓要 17 分鐘、補好幾天會超過半小時，手動跑時也可能撞上排程；
# 兩支同時抓會被 API 限流（HTTP 429，11/18 晚上撞過一次，當天明細缺一堆）。用 mkdir 當鎖，放超過 3 小時的當殘留清掉。
LOCK="${TMPDIR:-/tmp}/chailease-pcc-daily.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +180 2>/dev/null)" ]; then rmdir "$LOCK" 2>/dev/null && mkdir "$LOCK" 2>/dev/null || { echo "另一次還在抓，這次先不跑"; exit 0; }
  else echo "另一次還在抓，這次先不跑"; exit 0; fi
fi
trap 'rmdir "$LOCK" 2>/dev/null' EXIT
# 剛登入／剛喚醒時網路可能還沒接上：最多等 2 分鐘，連不到就這次先不算（下次喚醒或半小時後再試）
for i in $(seq 1 12); do
  if curl -s -m 5 -o /dev/null https://github.com 2>/dev/null; then break; fi
  [ "$i" = 12 ] && { echo "網路還沒通，這次先不抓（之後會再試）"; exit 0; }
  sleep 10
done
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git pull --rebase --autostash -q origin "$BRANCH"
# fetch-pcc.py 的結束代碼：0 每天都抓到；4 有幾天 API 掛、成功的天照寫；3 全掛、什麼都沒寫
set +e
python3 tools/fetch-pcc.py --date "${ARGS[0]:-}" --days "${ARGS[1]:-auto}"
RC=$?
set -e
case "$RC" in
  0|4) ;;
  3) git checkout -q -- leads/pcc; echo "標案 API 連不上，這次先不算（之後會再試）"; exit 0 ;;
  *) git checkout -q -- leads/pcc; echo "抓取失敗（結束代碼 $RC），這次先不算"; exit 1 ;;
esac
mkdir -p "$STAMP_DIR"
git add leads/pcc
if git diff --cached --quiet; then
  echo "沒有新資料，不用推"
  if [ "$RC" = 0 ]; then echo "$TODAY" > "$STAMP"; fi
  exit 0
fi
if [ "$RC" = 4 ]; then MSG="政府標案得標名單：$TODAY（部分日期 API 連不上）"; else MSG="政府標案得標名單：$TODAY"; fi
git commit -q -m "$MSG"
git push -q origin "HEAD:$BRANCH"
if [ "$RC" = 4 ]; then echo "推上 $BRANCH 了，但有幾天 API 連不上沒抓到（看上面）；這次不記「今天抓過」，之後會再試"; exit 0; fi
echo "$TODAY" > "$STAMP"
echo "推上 $BRANCH 了；GitHub Actions 會接著補成立日與資本額、合併進 main"
