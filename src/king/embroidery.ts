import * as THREE from 'three';
/** 자수 무늬. 실제 실이 지나간 길을 붓으로 찍듯 그린다. R=실이 덮은 정도, G=실의 높이(빛 받는 정도) */
class Loom {
  d: Float32Array; h: Float32Array;
  constructor(readonly w: number, readonly H: number, readonly mm: number, readonly wrapY = false) { this.d = new Float32Array(w * H); this.h = new Float32Array(w * H); }
  dab(x: number, y: number, r: number, hi = 1) { const X = x / this.mm, Y = y / this.mm, R = r / this.mm; for (let j = Math.floor(Y - R - 1); j <= Y + R + 1; j++) for (let i = Math.max(0, Math.floor(X - R - 1)); i <= Math.min(this.w - 1, X + R + 1); i++) { const l = Math.hypot(i + 0.5 - X, j + 0.5 - Y), a = Math.max(0, Math.min(1, R - l + 0.5)); if (!a) continue; const jj = this.wrapY ? ((j % this.H) + this.H) % this.H : j; if (jj < 0 || jj >= this.H) continue; const k = jj * this.w + i; this.d[k] = Math.max(this.d[k], a); this.h[k] = Math.max(this.h[k], a * hi * Math.sqrt(Math.max(0, 1 - (l / (R + 0.5)) ** 2))); } }
  line(f: (t: number) => [number, number], r: (t: number) => number, n = 90, hi = 1) { for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = f(t); this.dab(x, y, r(t), hi); } }
  /** 안으로 말리는 소용돌이 */
  curl(x: number, y: number, R: number, a0: number, dir: number, w: number, turns = 1.45) { this.line((t) => { const a = a0 + dir * t * turns * 6.283, r = R * (1 - t) ** 0.8 + w * 0.6; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }, (t) => w * (1 - 0.35 * t)); this.dab(x, y, w * 1.45, 1); }
  leaf(x: number, y: number, a: number, L: number, w: number) { this.line((t) => [x + Math.cos(a + t * 0.5) * L * t, y + Math.sin(a + t * 0.5) * L * t], (t) => w * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)) + 0.25, 24, 0.8); }
  tex() { const o = new Uint8Array(this.w * this.H * 4); for (let i = 0; i < this.d.length; i++) o.set([this.d[i] * 255, this.h[i] * 255, 0, 255], i * 4); const t = new THREE.DataTexture(o, this.w, this.H, THREE.RGBAFormat); t.wrapT = this.wrapY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
}
/** 앞섶 띠: 폭 30mm, 60mm 마다 반복되는 덩굴 */
export function bandTexture() {
  const L = new Loom(64, 128, 30 / 64, true), S = 60;
  L.line((t) => [15 + 6.2 * Math.sin(t * 6.283), t * S], () => 1.6, 160);
  for (const [s, y] of [[1, 15], [-1, 45]]) { L.curl(15 - s * 4.6, y, 6.3, s > 0 ? -0.6 : 3.74, s, 1.7, 1.25); L.leaf(15 + s * 7.5, y + 2, s > 0 ? 0.9 : 2.2, 6.5, 1.5); L.leaf(15 + s * 8.5, y - 6, s > 0 ? -0.2 : 3.3, 4.6, 1.3); }
  return L.tex();
}
/** 가슴 한가운데 자수: 폭 150mm, 높이 310mm. 아래(0)에서 위로 */
export function chestTexture() {
  const L = new Loom(300, 620, 0.5), cx = 75, Z = 1.42; // Z: 가로로 넓힌 정도
  const both = (f: (s: number) => void) => { f(1); f(-1); };
  L.line((t) => [cx, 22 + t * 250], () => 2.2, 400);
  for (let k = 0; k < 5; k++) { const y = 46 + k * 47, w = 1 + 0.07 * (k === 0 ? 1.8 : 0);
    both((s) => {
      L.curl(cx + s * 16.5 * w * Z, y + 10, 14.5, s > 0 ? 2.7 : 0.44, -s, 3.4, 1.7);               // 위로 말린 큰 고리
      L.curl(cx + s * 17.5 * w * Z, y - 13, 11.5, s > 0 ? 3.5 : -0.36, s, 3.0, 1.5);                // 아래 고리
      L.line((t) => [cx + s * (2 + 45 * Math.sin(t * 3.1416) ** 0.9), y - 22 + t * 45], () => 2.7, 90); // 둘을 감싸는 줄기
      L.leaf(cx + s * 44, y + 13, s > 0 ? 0.5 : 2.1, 11, 3.4); L.leaf(cx + s * 44, y - 9, s > 0 ? -0.9 : 3.5, 9.5, 2.8); L.leaf(cx + s * 3, y + 20, s > 0 ? 0.9 : 1.75, 9, 2.4);
    }); L.dab(cx, y - 23.5, 5.0, 1.4); L.dab(cx, y, 4.2, 1.2); }
  // 맨 아래 부채꼴 술
  for (let i = -4; i <= 4; i++) L.leaf(cx + i * 2.2, 24, -1.5708 + i * 0.27 - 0.2, 20 - Math.abs(i) * 1.6, 2.1); both((s) => { L.curl(cx + s * 24, 15, 7.5, s > 0 ? 2.4 : 0.7, -s, 1.6); L.curl(cx + s * 40, 26, 6, s > 0 ? 3.4 : -0.3, s, 1.4); });
  // 깃: 목을 따라 가로로 도는 고리
  both((s) => { for (let k = 0; k < 4; k++) { const x = cx + s * (12 + k * 17.5); L.curl(x, 287 + k * 0.8, 8.2, k % 2 ? 1.57 : -1.57, k % 2 ? s : -s, 2.3, 1.35); L.leaf(x + s * 8, 276, s > 0 ? 1.0 : 1.7, 9, 1.8); } });
  L.line((t) => [t * 150, 271.5 + 1.0 * Math.sin(t * 60)], () => 1.3, 420); L.line((t) => [t * 150, 303.5], () => 1.5, 420); L.dab(cx, 287, 4, 1.4);
  return L.tex();
}
