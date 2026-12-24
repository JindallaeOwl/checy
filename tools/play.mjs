// 장면을 만들어 필름처럼 찍는다. node tools/play.mjs <장면> [phone|desk]
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { mkdirSync } from 'node:fs';
const pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); mkdirSync('shots', { recursive: true });
const want = process.argv[2] ?? 'open', dev = process.argv[3] ?? 'phone', port = 5300 + (Math.random() * 300 | 0);
const sv = await createServer({ server: { port, hmr: false, ws: false }, logLevel: 'error' }); await sv.listen(); const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const [w, h, d] = dev === 'phone' ? [390, 844, 3] : [1440, 900, 1], p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d }); p.on('pageerror', (e) => console.log('ERR', e.message, e.stack?.split('\n')[1])); p.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|AudioContext/.test(m.text())))&&!/ebSocket|websocket|vite|Vite/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.goto(`http://localhost:${port}/?classic`); await p.waitForFunction(() => window.__stage, null, { timeout: 25000 }); await p.evaluate(() => { window.__stage.halt(); window.__stage.shot({}); });
await p.waitForTimeout(1500); // 천 워커 준비
/** 게임 시간을 sec 만큼 흘린다. 천 워커의 답을 기다리며 */
globalThis.run = (sec, dt = 1 / 48) => p.evaluate(async ([sec, dt]) => { for (let t = 0; t < sec; t += dt) { window.__stage.step(dt); for (let k = 0; k < 60 && window.__stage.king.busy; k++) await new Promise((r) => setTimeout(r, 1)); } }, [sec, dt]);
let n = 0; const snap = async (name) => { await p.screenshot({ path: `shots/p_${want}${process.env.TAG ?? ''}_${dev}_${String(n++).padStart(2, '0')}${name ? '_' + name : ''}.png`, scale: process.env.FULL ? 'device' : 'css' }); }, g = (f, a) => p.evaluate(f, a);
const S = await import('./scenes.mjs'); await S[want]({ run: globalThis.run, snap, g, p }); await b.close(); await sv.close(); process.exit(0);
