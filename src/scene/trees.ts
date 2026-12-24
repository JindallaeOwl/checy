import * as THREE from 'three';
import { rng, fbm } from '../render/noise';
import { GOUT, NEARER, shared } from '../render/shared';
import { terrain } from './terrain';
const TW = 64, TH = 128, NV = 8;
/** 침엽수 실루엣 8종을 가지 하나하나 그어서 만든다. R=모양, G=달빛 받은 가지, B=눈 얹힌 가지 */
function atlas() {
  const W = TW * NV, d = new Uint8Array(W * TH * 4), R = rng(77);
  const put = (v: number, x: number, y: number, c: number) => { x = Math.round(x); y = Math.round(y); if (x < 1 || y < 0 || x >= TW - 1 || y >= TH) return; const i = (y * W + v * TW + x) * 4; d[i] = 255; if (c) d[i + c] = 255; };
  const tree = (v: number, cx: number, base: number, h: number, w: number, dens: number, lean: number) => {
    const X = (y: number) => cx + lean * (y - base) / h + Math.sin(y * 0.11 + cx) * 0.7;
    for (let y = 0; y < h; y++) { const t = y / h, th = t < 0.5 ? 1.4 : 0.6; for (let k = -th; k <= th; k++) put(v, X(base + y) + k, base + y, 0); }
    const start = h * (0.08 + R() * 0.12);
    for (let y = start; y < h - 1; y += 1.5 + R() * (2.2 / dens)) {
      const t = (y - start) / (h - start), env = w * Math.pow(1 - t, 0.85) * (0.45 + 0.75 * R());
      for (const s of [-1, 1]) {
        if (R() > 0.55 + dens * 0.4) continue;
        const L = env * (0.55 + R() * 0.6), dr = 0.18 + R() * 0.4 * (1 - t), snow = R() < 0.22, th = 1 + (1 - t) * 2.2 * dens;
        for (let q = 0; q <= L; q++) {
          const f = q / Math.max(L, 1), yy = base + y - q * dr + f * f * L * 0.16, xx = X(base + y) + s * q, tk = th * (1 - f * 0.8);
          for (let k = 0; k <= tk; k++) put(v, xx, yy - k + (R() < 0.25 ? 1 : 0), 0);
          if (snow && f > 0.25 && R() < 0.7) put(v, xx, yy + 1, 2); else if (s > 0 && R() < 0.12) put(v, xx, yy - 1, 1);
        }
      }
    }
  };
  tree(0, 32, 0, 126, 21, 1, 0); tree(1, 30, 0, 122, 22, 0.9, 4); tree(2, 33, 0, 124, 25, 1.1, -2); tree(3, 32, 0, 120, 18, 0.65, 3);
  tree(4, 20, 0, 92, 15, 0.9, 1); tree(4, 41, 0, 124, 18, 1, -2); tree(5, 16, 0, 80, 12, 0.9, 0); tree(5, 33, 0, 120, 15, 1, 1); tree(5, 50, 0, 96, 12, 0.8, 0);
  tree(6, 32, 0, 118, 27, 0.85, -3); tree(7, 32, 0, 116, 12, 0.5, 5);
  const t = new THREE.DataTexture(d, W, TH, THREE.RGBAFormat); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export function makeTrees() {
  const R = rng(4242), P: number[] = [], U: number[] = [], S: number[] = [], I: number[] = [];
  const add = (r: number, az: number, h: number, v: number, flip: boolean) => {
    const a = (az * Math.PI) / 180, x = r * Math.sin(a), z = -r * Math.cos(a), t = terrain(x, z); 
    const w = h * 0.5, cx = Math.cos(a), cz = Math.sin(a), b = P.length / 3, y0 = t.y - h * 0.03, tone = R();
    for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      P.push(x + (sx * cx * w) / 2, y0 + sy * h, z + (sx * cz * w) / 2);
      U.push((v + (flip ? -sx : sx) * 0.492 + 0.5) / NV, sy); S.push(tone);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  // 앞쪽 비탈의 큰 나무: 화면 양옆을 듬성듬성 감싼다
  const near: [number, number, number][] = [[178, -14.6, 27], [190, -12.4, 18], [205, -10.2, 21], [186, 15.4, 25], [200, 12.4, 17], [176, -23, 27], [182, -25.4, 19], [190, -31, 26], [180, 27, 24], [196, 22.5, 19], [184, 36, 28], [186, -40, 27], [180, 45, 25], [188, -50, 28], [214, -7.2, 15], [208, 9.6, 19]];
  near.forEach(([r, a, h], i) => add(r, a, h, [0, 6, 3, 2, 1, 0, 1, 4, 6, 3, 5, 2, 0, 4, 7, 6][i], i % 2 === 0));
  let n = 0;
  for (let k = 0; k < 9000 && n < 760; k++) {
    const r = 210 * Math.pow(4.2, Math.pow(R(), 0.8)), az = (R() * 2 - 1) * 58, a = (az * Math.PI) / 180, x = r * Math.sin(a), z = -r * Math.cos(a);
    const t = terrain(x, z); if (t.y > 45 || t.rock > 0.3) continue;
    const cl = fbm(x / 95 + 5, z / 95, 3, 9), side = Math.min(1, Math.abs(az + 1) / 16);
    const want = Math.max(0, (cl - 0.56 + 0.13 * side + (az > 6 && az < 34 ? 0.06 : 0)) * 6) + 0.012;
    if (R() > want) continue;
    add(r, az, 13 + 11 * R() * R() + r * 0.008, (R() * NV) | 0, R() < 0.5); n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, tTree: { value: atlas() } },
    vertexShader: NEARER + 'in float tone; out vec2 vU; out float vT; void main(){ vU=uv; vT=tone; gl_Position=projectionMatrix*viewMatrix*vec4(nearer(position),1.); }',
    fragmentShader: GOUT + `in vec2 vU; in float vT; uniform sampler2D tTree;
      void main(){ vec4 t=texture(tTree,vU); if(t.r<.46) discard; emit(1.04+.16*vT+t.g*1.6*step(.5,t.g)+(t.b>.6?2.6:0.),1.,21.,0.,vec3(0.)); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 40; return mesh;
}
