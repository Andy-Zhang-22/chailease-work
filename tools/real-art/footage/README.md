# 實拍影片

來源都是 Pexels（免費、可修改、不必寫出處；不能原檔轉賣）。原檔不放 repo，只放裁短調過色的 10 秒循環。

| 用在 | 來源（pexels.com/video/） | 作者 | 開始秒 |
|---|---|---|---|
| 三重 白天 | 32341285 | Annie Chen | 17 |
| 三重 黃昏 | 32343885 | Annie Chen | 0 |
| 三重 晚上 | 32412194 | Annie Chen | 0（0.85 倍速） |

`python rain.py rain.mkv` 先做雨，再 `RAIN=rain.mkv OUT=輸出資料夾 bash clip.sh 來源.mp4 開始秒 r-<場景>-<時段> day|dusk|night "調色" 速度`，最後把天際線高度寫進 `street-film.js` 的 `SHOT`。

## 沒有實拍影片的區（live.py，版本 755）

一張真的照片做成 10 秒循環：`PH=照片資料夾 SK=天空影片資料夾 python3 live.py <區> day|dusk|night 0|1 r-<區>-<時段>[-rain].mp4`（多給一個檔名只存一格，先看那一格）。
每一區的裁切、地平線、河面、稜線、道路、窗戶範圍在 `AREA`；照片從維基共享資源下載，檔名與出處在 `assets/js/street-film.js` 的 `AREAS`。
