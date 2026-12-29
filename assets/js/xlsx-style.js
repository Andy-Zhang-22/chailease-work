/*
 * 匯出 Excel 的樣式：黃底粗體表頭、全框線、自動換行（版本 730）。
 *
 * SheetJS 社群版不寫儲存格樣式。以前用帶樣式的分支 xlsx-js-style，但它停在有已知漏洞的 SheetJS 0.18.5，沒有修過的版本。
 * 現在檔案由官方版產生，這裡再打開那個 xlsx（就是一個 zip）換掉樣式表，並在每一格標上用哪個樣式。
 * 只處理自己剛產生的檔，不碰使用者匯入的檔。
 */
(function (global) {
  'use strict';

  // cellXfs 的順序就是樣式編號：0 預設、1 表頭、2 內容置中、3 內容靠左
  const HEAD = 1; const CENTER = 2; const LEFT = 3;
  const side = (n) => `<${n} style="thin"><color rgb="FF000000"/></${n}>`;
  const xf = (font, fill, h) => `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">`
    + `<alignment horizontal="${h}" vertical="center" wrapText="1"/></xf>`;
  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><sz val="9"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    + '<fill><patternFill patternType="solid"><fgColor rgb="FFFFC000"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 2, 'center')}${xf(2, 0, 'center')}${xf(2, 0, 'left')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  /** 工作表 XML 的每一格標上樣式編號；leftCols＝靠左的欄（A、B…） */
  function markCells(xml, leftCols) {
    return xml.replace(/<c r="([A-Z]+)(\d+)"/g, (m, col, row) => `${m} s="${row === '1' ? HEAD : leftCols.has(col) ? LEFT : CENTER}"`);
  }

  /**
   * 把活頁簿寫成帶樣式的 xlsx（只有一張工作表、第一列是表頭）。
   * @param {object} wb SheetJS 的活頁簿
   * @param {Set<number>} left 靠左的欄（從 0 起算）
   * @returns {ArrayBuffer|Uint8Array}
   */
  function write(wb, left) {
    const X = global.XLSX;
    const zip = X.CFB.read(new Uint8Array(X.write(wb, { bookType: 'xlsx', type: 'array' })), { type: 'array' });
    const put = (path, fn) => {
      const f = X.CFB.find(zip, path);
      if (!f) throw new Error(`產生的 Excel 裡找不到 ${path}`);
      const bytes = new TextEncoder().encode(fn(new TextDecoder().decode(new Uint8Array(f.content))));
      f.content = bytes; f.size = bytes.length;
    };
    const cols = new Set([...left].map((c) => X.utils.encode_col(c)));
    put('/xl/styles.xml', () => STYLES);
    put('/xl/worksheets/sheet1.xml', (xml) => markCells(xml, cols));
    return X.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true });
  }

  global.XlsxStyle = { write, markCells, STYLES };
})(window);
