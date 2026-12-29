/**
 * 查歐噴的公司資料（company.g0v.ronny.tw，就是歐噴資料庫的「台灣公司資料 API」）都走這裡：先帶金鑰，用完換匿名慢慢查。
 *
 * 使用者 2026/12/28：「之後要查資料都先用歐噴的金鑰去查」。
 * 探路（Actions，2026/12/28）：
 *   - 金鑰每天有額度，用完回 429「record_quota_exceeded」，台灣時間 00:00 重算；標案很吃額度，當天標案先用完，這裡就沒得用。
 *   - 不帶金鑰照 IP 限速，一秒超過一家就開始擋；間隔 1.3 秒連查 60 家都過。
 * 所以：有金鑰間隔 0.3 秒；金鑰被擋（額度用完、失效）或用滿 maxWithKey 次就改匿名、間隔 1.3 秒；匿名也一直被擋就不再打，直接回失敗，
 * 由呼叫端退回政府官方的來源。金鑰只放在標頭，不印出來。
 */
const HOST = 'company.g0v.ronny.tw';
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {Function} base  真正連線的 fetch
 * @param {object} [o]
 * @param {string} [o.token]       預設讀環境變數 OPENFUN_TOKEN
 * @param {number} [o.maxWithKey]  這次最多帶金鑰查幾次（大量補資料的工作用，留額度給標案）；0＝不限
 * @returns fetch 一樣的函式，多三個：keyOk()＝金鑰還能用、dead()＝歐噴整個不通了、note()＝一行說明（給記錄用）
 */
export function openfunFetch(base, o = {}) {
  const token = String(o.token === undefined ? process.env.OPENFUN_TOKEN || '' : o.token).trim();
  const { maxWithKey = 0, keyGap = 300, anonGap = 1300, backoff = 10000, timeout = 45000 } = o;
  const st = { key: !!token, withKey: 0, anon: 0, blocked: 0, why: token ? '' : '沒有金鑰' };
  let line = Promise.resolve();
  let last = 0;
  const giveUp = () => st.blocked >= 3;
  const send = async (url, init, withKey) => {
    const wait = last + (withKey ? keyGap : anonGap) - Date.now();
    if (wait > 0) await nap(wait);
    last = Date.now();
    if (withKey) st.withKey += 1; else st.anon += 1;
    init = { ...init, signal: AbortSignal.timeout(timeout) };   // 逾時從真的送出去才開始算（排隊、等限流的時間不算）
    return base(url, withKey ? { ...init, headers: { ...((init && init.headers) || {}), Authorization: `Bearer ${token}` } } : init);
  };
  const one = async (url, init) => {
    if (giveUp()) return new Response('{"error":"stopped"}', { status: 429, headers: { 'content-type': 'application/json' } });
    if (st.key && maxWithKey && st.withKey >= maxWithKey) { st.key = false; st.why = `用滿 ${maxWithKey} 次，額度留給標案`; }
    if (st.key) {
      for (let i = 0; i < 2 && st.key; i += 1) {
        const r = await send(url, init, true);
        if (r.status !== 429 && r.status !== 401 && r.status !== 403) return r;
        const text = await r.text().catch(() => '');
        if (r.status === 429 && !/quota/i.test(text) && i === 0) { await nap(backoff); continue; }   // 只是太快：等一下再試一次
        st.key = false;
        st.why = /quota/i.test(text) ? '今天的額度用完了' : `金鑰被擋（${r.status}）`;
      }
    }
    for (let i = 0; ; i += 1) {
      const r = await send(url, init, false);
      if (r.status !== 429) { st.blocked = 0; return r; }
      if (i >= 1) { st.blocked += 1; return r; }
      await nap(backoff);
    }
  };
  const f = (url, init) => {
    let host = '';
    try { host = new URL(String(url)).host; } catch (e) { /* 不是網址就照原樣送 */ }
    if (host !== HOST) return base(url, init);
    const job = line.then(() => one(url, init));   // 一次一個，間隔才算得準
    line = job.catch(() => {});
    return job;
  };
  f.keyOk = () => st.key;
  f.dead = giveUp;
  f.note = () => `歐噴：帶金鑰 ${st.withKey} 次、匿名 ${st.anon} 次${st.why ? `（${st.why}）` : ''}${giveUp() ? '；一直被限流，後面改查官方' : ''}`;
  return f;
}

/** 一次查一批統編（bulkquery，一批 50 家）→ Map(統編 → 歐噴那一筆原始資料)；查不到、沒回來的不在裡面 */
export async function openfunBulk(fetchFn, ids, { size = 50, until = Infinity } = {}) {
  const out = new Map();
  const uniq = [...new Set(ids.filter((x) => /^\d{8}$/.test(x)))];
  for (let i = 0; i < uniq.length; i += size) {
    if (Date.now() > until || (fetchFn.dead && fetchFn.dead())) break;
    try {
      const r = await fetchFn(`https://${HOST}/api/bulkquery?ids=${uniq.slice(i, i + size).join(';')}`, { headers: { Accept: 'application/json' } });
      if (!r.ok) continue;
      const j = await r.json();
      Object.entries(j || {}).forEach(([id, v]) => { const d = v && (v.data || v); if (/^\d{8}$/.test(id) && d && typeof d === 'object') out.set(id, d); });
    } catch (e) { /* 這一批沒回來：呼叫端改查官方 */ }
  }
  return out;
}
