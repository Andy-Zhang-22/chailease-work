/*
 * 公司卡片的行業小場景（使用者 2026/12/28 選「做」）：工廠、工地、倉庫、店面，看不出行業的放一棟辦公大樓。
 * 只看已經有的資料：產業別 → 稅籍主行業代號 → 公司名。只是畫面，不寫資料、不影響分級與排序。
 * 圖是 tools/real-art/blender/trades.py 算的（透明底），樣式在 cg.css；他的照片照舊在右下角。
 */
(() => {
  const RULES = [   // 照順序，先中先用
    ['site', /營造|營建|工程|土木|裝潢|裝修|室內設計|建設|建築|鋼構|水電|消防|空調|冷氣|泥作|油漆|防水|鷹架|開發/],
    ['warehouse', /物流|貨運|倉儲|通運|運通|運輸|快遞|貨櫃|報關|船務|航運|海運|空運|進出口|貿易|批發|經銷|代理/],
    ['shop', /零售|餐飲|餐廳|小吃|飲料|咖啡|烘焙|麵包|麵店|超市|便利|門市|服飾|美容|美髮|藥局|診所|花店|百貨|旅館|飯店|民宿|補習|汽車(?!零)|機車(?!零)|寵物|電商|直播/],
    ['factory', /製造|加工|工廠|機械|精密|模具|鑄造|沖壓|塑膠|橡膠|金屬|五金|電子|半導體|光電|印刷|包裝|紡織|化工|食品|家具|零件|零組件|設備|鋼鐵|工業|材料|機電/],
  ];
  const byText = (t) => { const s = String(t || ''); const r = s && RULES.find(([, re]) => re.test(s)); return r ? r[0] : ''; };
  const byCode = (code) => {   // 財政部稅籍行業代號的前兩碼（中類）
    const n = Number(String(code || '').slice(0, 2)); if (!n) return '';
    return n >= 8 && n <= 34 ? 'factory' : n >= 41 && n <= 43 ? 'site' : (n >= 45 && n <= 46) || (n >= 49 && n <= 54) ? 'warehouse' : n === 47 || n === 48 || (n >= 55 && n <= 56) || (n >= 95 && n <= 96) ? 'shop' : '';
  };
  const NAME = { factory: '工廠', site: '工地', warehouse: '倉庫', shop: '店面', office: '辦公大樓' };
  function of(r) {
    const code = window.TaxInd && window.TaxInd.codeOf ? window.TaxInd.codeOf(r.taxId) : '';
    return byText(r.industry) || byCode(code) || byText(r.company) || 'office';
  }
  window.Trade = { of, byText, byCode, NAME };
})();
