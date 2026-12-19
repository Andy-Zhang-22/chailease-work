# 工廠清冊：在公司的 Windows 電腦上跑——經濟部的下載網站擋 GitHub Actions（2026/12/05 起 403，國外主機），公司電腦是台灣網路抓得到。
# 使用者 2026/12/05：「我不想每季再上傳，你不能自發性去更新嗎」→ 每月 19 日起（清冊約每月 18 日更新）抓一次：
#   curl.exe 下載生產中工廠清冊 zip → node tools/fetch-factory.mjs --zip <檔> --registry-only（轉成 leads/factory/registry.csv，不含負責人）→ 推上分支。
#   推上去之後 GitHub Actions「每月新設工廠」會被觸發（monthly-factory.yml 的 push paths），用新清冊重算新設工廠與剛買廠房。
# 由 pcc-daily.ps1、industry-monthly.ps1 開頭順便叫（兩個排程哪個有排都會跑到），也可以自己單獨跑。
#   - 這個月抓成功過就不再抓（%LOCALAPPDATA%\chailease-factory-month.txt）；今天試過（成功或失敗）就不重試（chailease-factory-last.txt）。
#   - 每次在 %LOCALAPPDATA%\chailease-factory.log 留一行。出錯不影響叫它的那支。
# 用法（PowerShell）：  powershell -ExecutionPolicy Bypass -File tools\factory-monthly.ps1        加 -Force 不管日期現在就抓
# 公司網路攔 HTTPS、Node 驗不過公司的憑證，所以下載用 Windows 內建的 curl.exe（Schannel，跟瀏覽器同一套信任，不是關掉驗證）。
param([switch]$Force)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$dir = if ($env:CHAILEASE_STAMP_DIR) { $env:CHAILEASE_STAMP_DIR } else { $env:LOCALAPPDATA }
$monthStamp = Join-Path $dir 'chailease-factory-month.txt'
$dayStamp = Join-Path $dir 'chailease-factory-last.txt'
$log = Join-Path $dir 'chailease-factory.log'
$today = Get-Date -Format 'yyyy-MM-dd'
$month = Get-Date -Format 'yyyy-MM'
# 這個月該有的期別（上個月，民國年月，例如 12 月要 11511）；手上的清冊到了這一期才算「這個月抓過了」
# （2026/12/19：政府還沒放新的一期，下載到跟上次一樣就記成抓過，整個月不再試）
$prev = (Get-Date).AddMonths(-1)
$want = '{0}{1:00}' -f ($prev.Year - 1911), $prev.Month
function Period { try { [string](Get-Content 'leads/factory/registry.json' -Raw -Encoding UTF8 | ConvertFrom-Json).period } catch { '' } }
function Note([string]$m) { Write-Host $m; Add-Content -Path $log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $m" -Encoding UTF8 }
if (-not $Force) {
  if ((Get-Date).Day -lt 19) { Write-Host '工廠清冊：每月 19 日起才抓'; exit 0 }
  if ((Test-Path $monthStamp) -and ((Get-Content $monthStamp -Raw).Trim() -eq $month) -and ((Period) -ge $want)) { Write-Host "工廠清冊：這個月抓過了（$month）"; exit 0 }
  if ((Test-Path $dayStamp) -and ((Get-Content $dayStamp -Raw).Trim() -eq $today)) { Write-Host '工廠清冊：今天試過了，明天再試'; exit 0 }
}
$online = $false
for ($i = 1; $i -le 12; $i++) {
  try { $null = Invoke-WebRequest -Uri 'https://github.com' -Method Head -UseBasicParsing -TimeoutSec 5; $online = $true; break } catch { Start-Sleep -Seconds 10 }
}
if (-not $online) { Write-Host '網路還沒通，這次先不抓（之後會再試）'; exit 0 }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Note '工廠清冊：找不到 Node.js，請先安裝 Node.js 22（LTS）'; exit 1 }
if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) { Note '工廠清冊：找不到 curl.exe（Windows 10 1803 起內建）'; exit 1 }
Set-Content $dayStamp $today
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
git pull --rebase --autostash -q origin $branch
if ($LASTEXITCODE -ne 0) { Note '工廠清冊：git pull 失敗（網路或登入問題）'; exit 1 }
# 下載網址照 data.gov.tw 6569 的索引 CSV（跟 fetch-factory.mjs 一樣），拿不到用已知的網址
$zipUrl = 'https://serv.gcis.nat.gov.tw/RDownLoad/Data/statistical/%E7%94%9F%E7%94%A2%E4%B8%AD%E5%B7%A5%E5%BB%A0%E6%B8%85%E5%86%8A.zip'
$idx = Join-Path $env:TEMP 'chailease-factory-index.csv'
& curl.exe -sSL --max-time 60 -A 'Mozilla/5.0' -o $idx 'https://www.ida.gov.tw/opendata/02/SDD6569.csv'
if ($LASTEXITCODE -eq 0 -and (Test-Path $idx)) {
  $m = [regex]::Match((Get-Content $idx -Raw -Encoding UTF8), 'https?://\S+?\.zip')
  if ($m.Success) { $zipUrl = $m.Value }
}
$zip = Join-Path $env:TEMP 'chailease-factory.zip'
& curl.exe -sSL --fail --max-time 600 -A 'Mozilla/5.0' -o $zip $zipUrl
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $zip) -or (Get-Item $zip).Length -lt 1000000) { Note "工廠清冊：下載失敗（curl $LASTEXITCODE），明天再試"; exit 1 }
& node tools/fetch-factory.mjs --zip $zip --registry-only
$rc = $LASTEXITCODE
Remove-Item $zip -ErrorAction SilentlyContinue
if ($rc -ne 0) { git checkout -q -- leads/factory; Note "工廠清冊：轉檔失敗（結束代碼 $rc），明天再試"; exit 1 }
git add leads/factory/registry.csv leads/factory/registry.json
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  if ((Period) -ge $want) { Set-Content $monthStamp $month; Note '工廠清冊：跟上次一樣，不用推'; exit 0 }
  Note "工廠清冊：政府還沒放出 $want 這一期，明天再試"; exit 0
}
git commit -q -m "工廠清冊：$today（公司電腦）"
git push -q origin "HEAD:$branch"
if ($LASTEXITCODE -ne 0) { Note '工廠清冊：git push 失敗（第一次會要你登入 GitHub；之後多半是網路）'; exit 1 }
Set-Content $monthStamp $month
Note "工廠清冊：抓好、推上 $branch 了（Actions 會接著重算新設工廠與剛買廠房）"
