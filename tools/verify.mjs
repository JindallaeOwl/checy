// 배포 파일(dist/index.html)을 실제로 눌러 보고, 디더 무늬가 시선에 붙어 있는지 수치로 잰다
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { mkdirSync } from 'node:fs';
const pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); mkdirSync('shots', { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const touch = async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }), p = await c.newPage(), err = [];
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); p.on('request', (r) => /^https?:/.test(r.url()) && err.push('외부 요청 ' + r.url()));
  await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(5000);
  await p.screenshot({ path: 'shots/_b0.png' }); await p.touchscreen.tap(195, 300); await p.waitForTimeout(5000); await p.screenshot({ path: 'shots/_b1.png' });
  await p.touchscreen.tap(195, 560); await p.waitForTimeout(3500); await p.screenshot({ path: 'shots/_b2.png' });
  await p.touchscreen.tap(195, 60); await p.waitForTimeout(3500); await p.screenshot({ path: 'shots/_b3.png' });
  console.log('배포본 오류:', err.length ? err : '없음', '스크롤 위치', await p.evaluate(() => scrollY + document.documentElement.scrollLeft)); await c.close();
};
const lock = async () => {
  const sv = await createServer({ server: { port: 5201 }, logLevel: 'error' }); await sv.listen();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }); await p.goto('http://localhost:5201/'); await p.waitForFunction(() => window.__stage, null, { timeout: 25000 });
  const grab = (look) => p.evaluate((look) => { const s = window.__stage; s.shot({ time: 12, look }); const g = s.pipe.renderer.getContext(), w = s.pipe.res.w, h = 300, y = s.pipe.res.h - 330, a = new Uint8Array(w * h * 4); 
    g.readPixels(0, y, w, h, g.RGBA, g.UNSIGNED_BYTE, a); return { w, h, d: Array.from({ length: w * h }, (_, i) => a[i * 4]) }; }, look);
  // 원근 때문에 이동량이 자리마다 달라서 20px 조각마다 가장 잘 맞는 이동을 찾는다
  const A = await grab([0, 0]);
  for (const [name, look] of [['호흡 수준 0.1도', [0.0018, 0.0009]], ['둘러보기 2.9도', [0.05, 0]]]) {
    const B = await grab(look); let lockd = 0, fixed = 0, n = 0; const mv = [];
    for (let py = 60; py < 240; py += 45) for (let px = 60; px < 500; px += 55) {
      let best = [2, 0]; const at = (dx, dy) => { let m = 0; for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) m += A.d[(py + y) * A.w + px + x] !== B.d[(py + y + dy) * A.w + px + x + dx]; return m / 400; };
      for (let dy = -6; dy <= 6; dy++) for (let dx = -10; dx <= 60; dx++) { if (px + dx < 0 || px + dx + 20 >= A.w) continue; const r = at(dx, dy); if (r < best[0]) best = [r, dx]; }
      lockd += best[0]; fixed += at(0, 0); mv.push(best[1]); n++;
    }
    console.log(`${name}: 조각별 이동 ${Math.min(...mv)}~${Math.max(...mv)}px, 무늬가 바뀐 픽셀 ${(100 * lockd / n).toFixed(1)}% (제자리 비교 ${(100 * fixed / n).toFixed(1)}%)`);
  }
  await p.close(); await sv.close();
};
const want = process.argv[2]; await Promise.all([want !== 'lock' && touch(), want !== 'touch' && lock()]); await b.close(); process.exit(0);
