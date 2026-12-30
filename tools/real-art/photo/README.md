# 真實照片做成會動的影片（跨年白天，版本 752）

底圖：Wikimedia Commons「Aerial panorama of Taipei's west from the perspective of Tamsui River.jpg」，Bob Tan，CC BY 4.0（有修改），放在 `work/pano.jpg`（寬 3840）。

順序：`mask.py`（天空遮罩）→ `base.py`（招牌換成「2027 新年快樂」、拿掉電話與店名）→ `env.py`、`bal.py num|bal|flag`、`crane.py`（Blender，用同一張照片當環境光）→ `film.py 構圖 時段 下雨 輸出` → `all.sh`（12 支一次算完、壓成 mp4）。

黃昏、陰天的天空用使用者自己拍的天空照片（`SKYDIR`），原檔不進 repo。影片 8 秒 192 格，頭尾接得起來。
