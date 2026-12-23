// Void-and-cluster 블루노이즈(Ulichney 1993)를 구워 src/generated/bluenoise.ts 로 저장한다.
import { writeFileSync } from 'node:fs';
const N = 128, T = N * N, SIG = 1.5, R = 7;
let s = 20231;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const K = [];
for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) K.push([x, y, Math.exp(-(x * x + y * y) / (2 * SIG * SIG))]);
const splat = (E, i, sign) => {
  const px = i % N, py = (i / N) | 0;
  for (const [x, y, w] of K) E[((py + y + N) % N) * N + ((px + x + N) % N)] += sign * w;
};
const pick = (E, B, want, max) => {
  let best = -1, v = max ? -Infinity : Infinity;
  for (let i = 0; i < T; i++) if (B[i] === want && (max ? E[i] > v : E[i] < v)) { v = E[i]; best = i; }
  return best;
};
const B = new Uint8Array(T), E = new Float64Array(T);
let n1 = 0;
while (n1 < T / 10) { const i = (rnd() * T) | 0; if (!B[i]) { B[i] = 1; splat(E, i, 1); n1++; } }
for (;;) {
  const c = pick(E, B, 1, true); B[c] = 0; splat(E, c, -1);
  const v = pick(E, B, 0, false); B[v] = 1; splat(E, v, 1);
  if (v === c) break;
}
const rank = new Int32Array(T);
{ const b = B.slice(), e = E.slice(); for (let r = n1 - 1; r >= 0; r--) { const c = pick(e, b, 1, true); b[c] = 0; splat(e, c, -1); rank[c] = r; } }
{ const b = B.slice(), e = E.slice(); for (let r = n1; r < T; r++) { const v = pick(e, b, 0, false); b[v] = 1; splat(e, v, 1); rank[v] = r; } }
const out = Buffer.alloc(T);
for (let i = 0; i < T; i++) out[i] = Math.floor((rank[i] * 256) / T);
writeFileSync(new URL('../src/generated/bluenoise.ts', import.meta.url),
  `// tools/gen-bluenoise.mjs 가 만든 파일. 직접 고치지 말 것.\nexport const BN_SIZE = ${N};\nexport const BN_DATA = '${out.toString('base64')}';\n`);
console.log('bluenoise ok');
