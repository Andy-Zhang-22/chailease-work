/*
 * 紀錄裡寫到成交了（版本 725）。使用者 2026/12/28 問「系統能判斷我有無成交嗎」，看了「寫到撥款了、已成交就跳出來問，你按一下才算」回「好」。
 *
 * 只負責「要不要問」，不填成交日、不改任何資料；一定要他按過才算（app.js 的 askDeal）。
 * 照字找、不用 AI；問錯比漏問煩（漏了還有「🎉 成交」按鈕），沒把握的一律不問：
 *   1. 一小句一小句看，要有「已經發生」的講法：已撥款、撥款了、撥款完成、撥完款、款項下來了、已成交、成交了…；單寫「撥款」不算。
 *   2. 那一小句是還沒發生的（等、還沒、預計、下週、撥款後、撥款中…）、以前的（去年、上次、6月成交）、問句，不算。
 *   3. 同一整句講到別家或別單位（銀行、和潤、合迪、微企、別的分公司…）、或是轉述（老闆說…）的，不算：他常記客戶跟別人借的事。
 *   4. 成交的是房子、廠房、標案、訂單、股票的，不算。
 */
(function (root) {
  'use strict';
  const half = (s) => String(s || '').replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');

  const DONE = '(?:已經?|剛剛?|剛才|今天|今日|昨天|終於|順利|成功|正式|全部|全數)';
  const YES = [
    new RegExp(`${DONE}.{0,4}(?:撥款|撥貸|放款|動撥|成交)`),
    /(?:已經?|剛剛?|今天|昨天|終於|順利)撥(?:了|完|下來|出去|\s*\d)/,
    /(?:撥款|撥貸|放款|動撥|成交)\s*(?:了|完成|完畢|成功|下來|囉|啦|嚕)/,
    /撥(?:完款|了款|下來了)/,
    /(?:款項?|錢)(?:已經?|都|今天|剛剛?)?(?:撥下來|下來|撥)(?:了|完成)/,
    /^\s*(?:撥款|成交)\s*[\d,.]+\s*(?:萬|億|仟|千|E)?\s*$/i,
    /^\s*(?:恭喜)?成交\s*$/,
  ];
  const NOT_YET = /還沒|還未|尚未|未撥|未動|沒|不|無法|等|待|預計|預定|預期|希望|想|要撥|要放|要成交|才|準備|如果|若|假如|能|可以|可望|有望|有機會|應該|可能|快|即將|將|差|會|撥款中|(?:撥款|撥貸|放款|動撥|成交)(?:完成|完|了)?(?:之?後|以後|前|之前|中|時|條件|日|文件|流程|進度|金額?再)|明天|後天|下週|下周|下個?月|月底|明年|年後|年前|確認|是否|有無|再撥|再成交|分次/;
  const OLD = /去年|前年|大前年|\d\s*年前|幾年前|以前|之前|上次|上回|當時|當年|曾|過去|過往|成交過|撥款過|放款過|(?:\d{1,2}|[一二三四五六七八九十]+)\s*月/;
  const OTHERS = /銀行|銀|農會|信用?合作社|郵局|信保|和潤|和運|合迪|新鑫|裕融|裕富|裕邦|台新|臺新|永豐|日盛|富邦|國泰|中信|玉山|第一金|一銀|華南|彰銀|合庫|土銀|兆豐|元大|凱基|遠東|遠銀|聯邦|星展|歐力士|台灣大|融資公司|同業|別家|別人|其他家|他們|對方|人家|民間|代辦|當鋪|融專|微企|大企|城中|城北|城東|新北|桃園|林口|板橋|中壢|台北|臺北|分公司|學長|同事|同仁|協銷|政府|補助|業主|券商/;
  const TOLD = /(?:說|講|表示|回覆|回復|透漏|透露|聽說|聽到)/;
  const THINGS = /房|屋|土地|地主|廠|店面|車位|標案|得標|訂單|股票|股份|交易|成交價|成交量|案場|建案|客人|買賣|工程款|貨款/;
  const ASK = /嗎|呢$|沒有?$|了沒/;

  const UNIT = { 億: 100000, E: 100000, 千萬: 10000, 仟萬: 10000, 百萬: 1000, 萬: 10, 千: 1, 仟: 1 };   // 換成仟元
  const AMOUNT = /(\d[\d,.]*)\s*(億|[千仟百]?萬|仟|千|E)/i;

  /** 紀錄文字 → { say 那一小句原話, amount 金額原字（沒寫就空字串）, amountK 仟元 }；不該問的回 null */
  function read(text) {
    const lines = half(text).split(/[\n。;]+/);
    for (const line of lines) {
      if (OTHERS.test(line)) continue;
      const parts = line.match(/[^,、!?()~]+[,、!?()~]?/g) || [];
      for (let i = 0; i < parts.length; i += 1) {
        const c = parts[i].replace(/[,、!?()~]$/, '').trim();
        if (!c || /\?$/.test(parts[i]) || !YES.some((re) => re.test(c))) continue;
        if (NOT_YET.test(c) || OLD.test(c) || THINGS.test(c) || ASK.test(c)) continue;
        if (TOLD.test(parts.slice(0, i + 1).join(''))) continue;
        const m = AMOUNT.exec(c) || AMOUNT.exec(line);
        return { say: c.slice(0, 40), amount: m ? m[0].replace(/\s+/g, '') : '', amountK: m ? Math.round(Number(m[1].replace(/,/g, '')) * UNIT[m[2].toUpperCase()]) || 0 : 0 };
      }
    }
    return null;
  }

  const api = { read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Deal = api;
})(typeof window !== 'undefined' ? window : globalThis);
