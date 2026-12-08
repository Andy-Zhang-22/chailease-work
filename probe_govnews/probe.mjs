// 探路（不合併）：歐噴「全政府公告全文搜尋」能不能找出北北桃、資本額 500 萬～5 億、成立 15 年內的公司。
const ES = 'https://elastic-govnews.api.openfun.dev';
const TOKEN = (process.env.OPENFUN_TOKEN || '').trim();
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}`, 'User-Agent': 'Mozilla/5.0 chailease-probe' };
const DAYS = Number(process.env.DAYS || 30);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function es(body) {
  const r = await fetch(`${ES}/gov-news_announcements/_search`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`ES ${r.status} ${t.slice(0, 300)}`);
  return JSON.parse(t);
}
const KW = ['核定補助', '補助名單', '獲補助', '補助計畫核定', '審查結果', '核定名單', '核准投資', '核准赴', '對外投資', '赴中國大陸投資', '僑外投資', '得獎名單', '獲獎', '入選名單', '小型企業創新研發', 'SBIR', '產業升級', '優良廠商', '績優廠商', '新廠', '擴廠', '動土', '投資臺灣', '根留臺灣', '中小企業加速投資'];
const CO = /[一-鿿A-Za-z0-9（）()]{2,30}?(?:股份有限公司|有限公司)/g;
const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ');

async function main() {
  if (!TOKEN) { console.log('沒有 OPENFUN_TOKEN'); return; }
  // 1. 收錄哪些機關
  const agg = await es({ size: 0, aggs: { by_org: { terms: { field: 'org_name.keyword', size: 500 } } } });
  const orgs = agg.aggregations.by_org.buckets;
  console.log(`總公告數 ${agg.hits.total?.value ?? agg.hits.total}，機關 ${orgs.length} 個`);
  const pick = orgs.filter((b) => /經濟|投資|產業|中小|商業|貿易|國發|科技|勞動|工業|金管|國科|數位|臺北市|新北市|桃園市/.test(b.key));
  console.log('相關機關：' + pick.map((b) => `${b.key}(${b.doc_count})`).join('、'));
  const recent = await es({ size: 0, query: { range: { time: { gte: `now-${DAYS}d`, lte: 'now' } } }, aggs: { by_org: { terms: { field: 'org_name.keyword', size: 500 } } } });
  console.log(`近 ${DAYS} 天公告 ${recent.hits.total?.value}，有發公告的機關 ${recent.aggregations.by_org.buckets.length} 個`);

  // 2. 關鍵字搜
  const names = new Map(); // name -> [{kw,title,org,time,url}]
  const kwStat = {};
  for (const kw of KW) {
    const j = await es({ size: 200, _source: ['title', 'content_text', 'attachments', 'org_name', 'time', 'source_url'],
      query: { bool: { must: [{ multi_match: { query: kw, type: 'phrase', fields: ['title^3', 'content_text'] } }], filter: [{ range: { time: { gte: `now-${DAYS}d`, lte: 'now' } } }] } },
      sort: [{ time: 'desc' }] });
    const hits = j.hits.hits; let n = 0; const orgsHit = new Set();
    for (const h of hits) {
      const s = h._source; orgsHit.add(s.org_name);
      const text = strip(s.title) + ' ' + strip(s.content_text) + ' ' + strip(JSON.stringify(s.attachments || ''));
      for (const m of new Set(text.match(CO) || [])) {
        let nm = m.replace(/^.*[之的（(、，,：:包括由為與及和】」「]/, '').replace(/^[0-9０-９一二三四五六七八九十（）()]+/, '');
        if (nm.length < 6) continue;
        n++;
        if (!names.has(nm)) names.set(nm, []);
        names.get(nm).push({ kw, title: String(s.title || '').slice(0, 60), org: s.org_name, time: String(s.time || '').slice(0, 10), url: s.source_url });
      }
    }
    kwStat[kw] = { hits: j.hits.total?.value ?? hits.length, got: hits.length, names: n, orgs: [...orgsHit].slice(0, 6).join('、') };
    await sleep(300);
  }
  console.log('\n關鍵字｜公告數｜抽到公司名次數｜發布機關（前 6）');
  for (const [k, v] of Object.entries(kwStat)) console.log(`${k}｜${v.hits}｜${v.names}｜${v.orgs}`);
  console.log(`\n不重複公司名 ${names.size}`);

  // 3. 對商工登記（g0v）
  const list = [...names.keys()];
  const info = {};
  console.log('名字樣本：' + list.slice(0, 25).join('、'));
  let dbg = 0;
  for (const nm of list) {
    try {
      const r = await fetch(`https://company.g0v.ronny.tw/api/search?q=${encodeURIComponent(nm)}&alive_only=true&page=1`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const t = await r.text();
      if (dbg < 2) { console.log('g0v 回應', r.status, t.slice(0, 300)); dbg++; }
      const j = JSON.parse(t);
      const arr = Array.isArray(j.data) ? j.data : Object.values(j.data || {});
      const d = arr.find((x) => (x['公司名稱'] || x['商業名稱'] || '') === nm) || null;
      if (d) info[nm] = d;
    } catch (e) { if (dbg < 4) { console.log('g0v 失敗', String(e).slice(0, 120)); dbg++; } }
    await sleep(250);
  }
  if (Object.keys(info).length) console.log('g0v 一筆的鍵：', Object.keys(Object.values(info)[0]).join(','));
  const cut = new Date(); cut.setFullYear(cut.getFullYear() - 15);
  const rows = [];
  for (const nm of list) {
    const d = info[nm]; if (!d) continue;
    const id = d['統一編號'] || d['統編'] || d.id || d['統編'] || '';
    const addr = d['公司所在地'] || d['地址'] || '';
    const cap = Number(String(d['資本總額(元)'] || d['資本額(元)'] || 0).replace(/,/g, ''));
    const f = d['核准設立日期'] || {}; const fy = f.year || 0;
    const founded = fy ? new Date(fy, (f.month || 1) - 1, f.day || 1) : null;
    const status = d['登記現況'] || d['現況'] || '';
    rows.push({ nm, id, addr, cap, founded, status, src: names.get(nm) });
  }
  const city = (a) => /^(臺北市|台北市|新北市|桃園市|桃園縣)/.test(a);
  const ok = rows.filter((r) => city(r.addr) && r.cap >= 5e6 && r.cap <= 5e8 && r.founded && r.founded >= cut && !/解散|廢止|撤銷/.test(r.status));
  console.log(`對到登記 ${rows.length}；北北桃 ${rows.filter((r) => city(r.addr)).length}；再加資本額 500 萬～5 億 ${rows.filter((r) => city(r.addr) && r.cap >= 5e6 && r.cap <= 5e8).length}；再加成立 15 年內且存續 ${ok.length}`);
  const byKw = {};
  for (const r of ok) for (const k of new Set(r.src.map((s) => s.kw))) byKw[k] = (byKw[k] || 0) + 1;
  console.log('合格家數按關鍵字：' + JSON.stringify(byKw));
  console.log('\n樣本（最多 15）：');
  for (const r of ok.slice(0, 15)) {
    const s = r.src[0];
    console.log(`${r.nm}｜${r.id}｜${r.addr.slice(0, 6)}｜資本 ${Math.round(r.cap / 1e4)} 萬｜設立 ${r.founded.toISOString().slice(0, 7)}｜${s.kw}｜${s.org}｜${s.time}｜${s.title}｜${s.url}`);
  }
}
main().catch((e) => { console.log('失敗：', String(e).slice(0, 500)); process.exit(1); });
