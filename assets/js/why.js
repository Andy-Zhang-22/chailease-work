/*
 * 「為什麼打這家」一句話（版本 547）。
 *
 * 使用者 2026/12/11：「綜合我的訊號別，我發現有點亂，可以怎麼改正找出資金需求強烈的客戶群」→ 看了盤點後回「合併」（先做三件風險低的）。
 * 找名單上約 60 顆籤，混了「缺錢的證據」和「只是描述公司」的標籤。這裡把缺錢的證據分成四類：
 *   A 在外面借錢：跟同業借、循環借款、動保多家金主、最近買設備
 *   B 剛買／租場所：剛買廠房、剛租廠房、剛搬進新租辦公室、剛買辦公室／廠辦、剛有新廠／新工地、剛登記工廠、進駐新商辦、廠房／辦公室剛蓋好
 *   C 接了標案：剛得標、經常得標、得標金額超過資本額 2 倍、營收推估達標
 *   D 在擴編增資：本期增資、半年內增資多次、徵才擴編、徵財務主管、研發／創業補助、縣市補助
 * 其他（目標行業、104 徵才中、剛做進出口、剛換董監…）是背景，不算。
 * 卡片和詳細頁只寫一句「為什麼打」：挑一個最有力的訊號（B 的實價登錄四籤最先，再來 A、B 其他、D、C），後面補「也：其他幾類」；其他籤收起來。
 * 只是顯示與記錄，不改每日新名單的排序。
 */
(function (global) {
  'use strict';

  const LAYERS = [
    { key: 'A', label: '在外面借錢', re: /^(跟同業借|利率不敏感|循環借款|動保 \d+ 家金主|最近買設備)/ },
    { key: 'B', label: '剛買／租場所', re: /^(剛買廠房|剛租廠房|剛搬進新租辦公室|剛買辦公室|剛有新|剛登記工廠|進駐新商辦|廠房剛蓋好|辦公室剛蓋好|新建物剛蓋好|倉儲剛蓋好|正在蓋)/ },
    { key: 'C', label: '接了標案', re: /^(剛得標|經常得標|得標金額超過資本額|營收推估達標)/ },
    { key: 'D', label: '在擴編增資', re: /^(本期增資|半年內增資|徵才擴編|104 徵財務主管|剛拿到(研發|創業)補助|縣市補助)/ },
  ];
  // 實價登錄四籤：使用者覺得最準（打 30 家約到 3、禁推 0），一句話先寫它
  const PLACE_RE = /^(剛買廠房|剛租廠房|剛搬進新租辦公室|剛買辦公室)/;
  const LEAD_ORDER = ['B*', 'A', 'B', 'D', 'C'];
  const isRisk = (s) => /^⚠ /.test(String(s || ''));

  /** 這個訊號屬於哪一類（'A'～'D'），背景的回 '' */
  function layerOf(sig) {
    const s = String(sig || '').trim();
    const hit = LAYERS.find((l) => l.re.test(s));
    return hit ? hit.key : '';
  }
  const labelOf = (key) => (LAYERS.find((l) => l.key === key) || {}).label || '';

  /**
   * signals（字串陣列）→ { line, lead, layer, layers, rest }
   *   lead：拿來寫那一句的訊號；layer：它的類別（背景的是 ''）；layers：這家中了哪幾類（照 A～D）；
   *   rest：其他訊號（不含 lead，⚠ 也不含——⚠ 另外標）；line：「剛買廠房（…）；也在外面借錢」
   */
  function of(signals) {
    const list = [...new Set((signals || []).map((s) => String(s || '').trim()).filter(Boolean))];
    const layers = LAYERS.map((l) => l.key).filter((k) => list.some((s) => layerOf(s) === k));
    let lead = '';
    for (const k of LEAD_ORDER) {
      lead = k === 'B*' ? list.find((s) => PLACE_RE.test(s)) : list.find((s) => layerOf(s) === k);
      if (lead) break;
    }
    const layer = lead ? layerOf(lead) : '';
    if (!lead) lead = list.find((s) => !isRisk(s)) || '';
    const also = layers.filter((k) => k !== layer).map(labelOf);
    const line = !lead ? '' : layer
      ? `${lead}${also.length ? `；也${also.join('、')}` : ''}`
      : `只有背景訊號：${lead}`;
    return { line, lead, layer, layers, rest: list.filter((s) => s !== lead && !isRisk(s)) };
  }

  global.Why = { LAYERS, layerOf, labelOf, of };
})(typeof window !== 'undefined' ? window : globalThis);
