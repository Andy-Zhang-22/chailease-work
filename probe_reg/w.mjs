import { spawnSync } from 'node:child_process';
const r = spawnSync('node', ['tools/fetch-openfun.mjs', '--dry', '--only', 'wage', '--months', '3'], { encoding: 'utf8' });
console.log(`${r.stdout}${r.stderr}`.split('\n').map((x) => '驗 ' + x).join('\n'));
