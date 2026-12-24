// 사용법: node tools/shots.mjs [이름...]  — 개발 서버를 띄우고 정해진 장면을 찍는다
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
mkdirSync('shots', { recursive: true });
const sv = await createServer({ server: { port: 5199 }, logLevel: 'warn' }); await sv.listen();
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const views = { phone: [390, 844, 3], desk: [1440, 900, 1], wide: [844, 390, 3] };
const scenes = { seat: {}, first: { storm: 0.86 }, board: { pose: 'board' }, foe: { pose: 'foe' } };
const only = process.argv.slice(2);
await Promise.all(Object.entries(views).map(async ([v, [w, h, d]]) => {
  if (only.length && !only.some((o) => o.startsWith(v))) return;
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d });
  p.on('console', (m) => m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('GPU stall')) ? (console.log(v, m.text().slice(0, 1500)), m.text().includes('500') && process.exit(1)) : 0); p.on('pageerror', (e) => { console.log(v, 'ERR', e.message); process.exit(1); });
  const t0 = Date.now(); await p.goto('http://localhost:5199/?classic'); await p.waitForFunction(() => window.__stage, null, { timeout: 25000 });
  console.log(v, 'boot ms', Date.now() - t0, await p.evaluate(() => JSON.stringify([window.__stage.pipe.res, window.__stage.rig.poses.seat.pos, window.__stage.rig.poses.seat.fov])));
  for (const [n, s] of Object.entries(scenes)) {
    if (only.length && !only.includes(v) && !only.includes(v + '-' + n)) continue;
    await p.evaluate((o) => window.__stage.shot(o), s); await p.screenshot({ path: `shots/${v}-${n}.png` });
  }
  await p.close();
}));
await b.close(); await sv.close();
