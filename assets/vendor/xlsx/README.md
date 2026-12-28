# SheetJS 社群版 0.20.3（Apache-2.0）

`xlsx.min.js` 是官方網站的 `https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.core.min.js`，原檔沒改過。
SHA-256：`197255b0c278588117e45c14c1b25398562864cd9ffa9752c4b4d29f6d9bfd27`

- 新版只在官方網站發布，npm 的 `xlsx` 停在有已知漏洞的 0.18.5，升級時不要從 npm 拿。
- 用 core 版：讀得了 .xlsx 和舊的 .xls（mini 版讀不了 .xls）。
- 社群版不寫儲存格樣式，匯出的黃底表頭、框線、自動換行由 `assets/js/xlsx-style.js` 補上（版本 730 以前用 `xlsx-js-style` 1.2.0，底子是 0.18.5）。
