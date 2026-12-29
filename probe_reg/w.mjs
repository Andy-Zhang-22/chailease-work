// 只印筆數與提醒
import { execFileSync } from 'node:child_process';
const B = 'https://data.openfun.tw/api/v1/datasets/', e = encodeURIComponent, H = { Authorization: `Bearer ${process.env.OPENFUN_TOKEN}`, 'User-Agent': 'Mozilla/5.0' };
const T = {
  '欠稅': `tw.gov.mof~txn~major-tax-arrears/records?per_page=1&page=1&type=${e('營利事業')}`,
  '欠稅2': `tw.gov.mof~txn~major-tax-arrears/records?per_page=1&page=1&type=${e('個人與營利事業')}`,
  '法院': 'tw.gov.judicial~txn~court-notice/records?per_page=1&page=1',
  '金管會': `tw.gov.fsc~txn~major-sanction/records?per_page=1&page=1&${e('發文日期')}%3E%3D2023-12-30`,
  '預售屋': `tw.gov.moi.land~ref~plvr-presale-filing/records?per_page=1&page=1&city=${e('新北市')}&${e('申報備查日期.日期')}%3E%3D2025-12-30`,
  '補助': `tw.openfun~txn~tw-country-grants/records?per_page=100&page=1&${e('縣市')}=${e('新北市')}&${e('會計年度')}=115&q=${e('公司')}`,
};
for (const [k, u] of Object.entries(T)) { const r = await fetch(B + u, { headers: H }); const j = await r.json().catch(() => ({})); console.log('驗', k, r.status, 'total', j.total, 'warnings', JSON.stringify(j.warnings || null), k === '補助' ? `有統編 ${(j.records || []).filter((x) => /^\d{8}$/.test(x['補助對象.統一編號'] || '')).length}/${(j.records || []).length}` : ''); }
try { console.log(execFileSync('node', ['tools/fetch-openfun.mjs', '--dry', '--only', 'wage', '--months', '1'], { encoding: 'utf8' }).split('\n').map((x) => '驗 ' + x).join('\n')); } catch (x) { console.log('驗 失敗', x.stdout, x.stderr); }
