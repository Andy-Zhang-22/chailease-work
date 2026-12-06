# 公司／商業每月設立、變更登記清冊：在公司的 Windows 電腦上下載——經濟部的清冊網站（serv.gcis.nat.gov.tw）2026/12 起擋 GitHub Actions（403，國外主機），
# 公司電腦是台灣網路抓得到。使用者 2026/12/06 選「改由公司電腦每月自動抓」（版本 503）。
#   每月 6 日起（清冊約每月 5 日產製）：node tools/fetch-leads.mjs --download-only 只下載 PDF（公司、商業各一份資料夾）
#   → 用暫存的 git index 把 PDF 做成一個 commit，推到 inbox/gcis-<期別> 分支（不動工作目錄、也不進主分支的歷史）
#   → GitHub Actions「收公司電腦下載的清冊」（inbox-gcis.yml）解析成 CSV 寫進 leads/、刪掉 inbox 分支、接著補成立年。
# 由 pcc-daily.ps1、industry-monthly.ps1 開頭順便叫（兩個排程哪個有排都會跑到），也可以自己單獨跑。
#   - leads/index.json 已經有查詢頁上最新那一期就不抓；今天試過（成功或失敗）就不重試（%LOCALAPPDATA%\chailease-gcis-last.txt）。
#   - 每次在 %LOCALAPPDATA%\chailease-gcis.log 留一行。出錯不影響叫它的那支。
# 用法（PowerShell）：  powershell -ExecutionPolicy Bypass -File tools\gcis-monthly.ps1        加 -Force 不管日期、今天試過沒，現在就抓
param([switch]$Force)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$dir = if ($env:CHAILEASE_STAMP_DIR) { $env:CHAILEASE_STAMP_DIR } else { $env:LOCALAPPDATA }
$dayStamp = Join-Path $dir 'chailease-gcis-last.txt'
$log = Join-Path $dir 'chailease-gcis.log'
$today = Get-Date -Format 'yyyy-MM-dd'
function Note([string]$m) { Write-Host $m; Add-Content -Path $log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $m" -Encoding UTF8 }
if (-not $Force) {
  if ((Get-Date).Day -lt 6) { Write-Host '登記清冊：每月 6 日起才抓'; exit 0 }
  if ((Test-Path $dayStamp) -and ((Get-Content $dayStamp -Raw).Trim() -eq $today)) { Write-Host '登記清冊：今天試過了，明天再試'; exit 0 }
}
$online = $false
for ($i = 1; $i -le 12; $i++) {
  try { $null = Invoke-WebRequest -Uri 'https://github.com' -Method Head -UseBasicParsing -TimeoutSec 5; $online = $true; break } catch { Start-Sleep -Seconds 10 }
}
if (-not $online) { Write-Host '網路還沒通，這次先不抓（之後會再試）'; exit 0 }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Note '登記清冊：找不到 Node.js，請先安裝 Node.js 22（LTS）'; exit 1 }
if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) { Note '登記清冊：找不到 curl.exe（Windows 10 1803 起內建）'; exit 1 }
Set-Content $dayStamp $today
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
git pull --rebase --autostash -q origin $branch
if ($LASTEXITCODE -ne 0) { Note '登記清冊：git pull 失敗（網路或登入問題）'; exit 1 }
$env:CHAILEASE_FETCH_VIA = 'curl'

# 已經有的期別（Actions 抓到的、或之前推過被收進來的）
function Have([string]$indexPath) {
  try { return @((Get-Content $indexPath -Raw -Encoding UTF8 | ConvertFrom-Json).periods.PSObject.Properties.Name) } catch { return @() }
}
$work = Join-Path $env:TEMP 'chailease-gcis'
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
$kinds = @(
  @{ kind = 'cmpy'; index = 'leads\index.json'; cities = '' },
  @{ kind = 'bms'; index = 'leads\biz\monthly\index.json'; cities = '新北市,臺北市' }
)
$got = @()
foreach ($k in $kinds) {
  $out = Join-Path $work $k.kind
  $a = @('tools/fetch-leads.mjs', '--kind', $k.kind, '--download-only', $out)
  if ($k.cities) { $a += @('--cities', $k.cities) }
  & node @a
  if ($LASTEXITCODE -ne 0) { Note "登記清冊（$($k.kind)）：下載失敗（結束代碼 $LASTEXITCODE），明天再試"; continue }
  $man = Get-Content (Join-Path $out 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ((Have (Join-Path $root $k.index)) -contains [string]$man.period) { Write-Host "登記清冊（$($k.kind)）：$($man.period) 已經有了"; Remove-Item $out -Recurse -Force; continue }
  $got += @{ kind = $k.kind; period = [string]$man.period; dir = $out }
}
if (-not $got.Count) { Note '登記清冊：沒有新的期別要推'; exit 0 }

# 用暫存的 index 做 commit：工作目錄、目前分支都不動
$period = ($got | ForEach-Object { $_.period } | Sort-Object | Select-Object -Last 1)
$env:GIT_INDEX_FILE = Join-Path $work 'index'
try {
  git read-tree HEAD
  foreach ($g in $got) {
    Get-ChildItem $g.dir -File | ForEach-Object {
      $h = (git hash-object -w -- $_.FullName).Trim()
      git update-index --add --cacheinfo "100644,$h,inbox/$($g.kind)/$($_.Name)"
    }
  }
  $tree = (git write-tree).Trim()
} finally { Remove-Item Env:\GIT_INDEX_FILE }
# 上次推的還沒被 Actions 收走（還在跑、或失敗了），不要再推一次；失敗的話看 Actions「收公司電腦下載的清冊」
git ls-remote --exit-code -q origin "refs/heads/inbox/gcis-$period" | Out-Null
if ($LASTEXITCODE -eq 0) { Note "登記清冊：inbox/gcis-$period 還在（上次推的還沒收完），這次不推"; exit 0 }
$msg = "登記清冊 PDF：$(($got | ForEach-Object { "$($_.kind) $($_.period)" }) -join '、')（公司電腦）"
$commit = (git commit-tree $tree -p HEAD -m $msg).Trim()
git push -q origin "${commit}:refs/heads/inbox/gcis-$period"
if ($LASTEXITCODE -ne 0) { Note '登記清冊：git push 失敗（第一次會要你登入 GitHub；之後多半是網路）'; exit 1 }
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
Note "登記清冊：$msg 推上去了（Actions 會解析進 leads/）"
