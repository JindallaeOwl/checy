import * as THREE from 'three';
import { box, lathe, smax, smin } from '../model/sdf';
import { model } from '../model/store';
import { rng, vnoise } from '../render/noise';
import { solidMaterial } from '../render/solid';
import { GOUT, ID, shared } from '../render/shared';
import { GROUND } from './terrain';

export const SQ = 0.058, BOARD_TOP = 0.034, FRAME = 0.268;
/** 파일(0=a..7=h), 랭크(0=내 쪽 첫 줄) → 칸 중심 */
export const squarePos = (f: number, r: number) => new THREE.Vector3((f - 3.5) * SQ, BOARD_TOP, (3.5 - r) * SQ);
const HX = 0.6, HZ = 0.56, CZ = 0.06, TOP = 0, TH = 0.055;

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) { const m = new THREE.Mesh(geo, mat); m.layers.enable(1); g.add(m); return m; }

export function makeTable() {
  const root = new THREE.Group(), R = rng(12);
  // ---- 상판: 널빤지 6장. 길이와 높이가 조금씩 다르고 가장자리가 닳았다
  const N = 6, pw = (HZ * 2) / N, pl = Array.from({ length: N }, () => ({ l: HX - R() * 0.022, r: HX - R() * 0.022, y: -R() * 0.0035 }));
  const nick = (x: number, y: number, z: number) => (vnoise(x * 34 + y * 20, z * 34 + y * 27, 5) - 0.5) * 0.004 + (vnoise(x * 9, z * 9, 6) - 0.5) * 0.003;
  const top = (x: number, y: number, z: number) => {
    let d = 1e9;
    const i0 = Math.floor((z - CZ + HZ) / pw);
    for (let i = Math.max(0, i0 - 1); i <= Math.min(N - 1, i0 + 1); i++) {
      const p = pl[i], cx = (p.r - p.l) / 2, hx = (p.r + p.l) / 2, cz = CZ - HZ + pw * (i + 0.5);
      d = Math.min(d, box(x - cx, y - (TOP - TH / 2 + p.y), z - cz, hx, TH / 2, pw / 2 - 0.0016, 0.006));
    }
    const edge = Math.max(Math.abs(x) - HX + 0.05, Math.abs(z - CZ) - HZ + 0.05);
    return d + nick(x, y, z) * Math.max(0, Math.min(1, edge / 0.04 + 0.35));
  };
  add(root, model('top', top, { min: [-HX - 0.02, TOP - TH - 0.02, CZ - HZ - 0.02], max: [HX + 0.02, 0.02, CZ + HZ + 0.02], cell: [0.022, 0.0105, 0.0112], aoScale: 0.02 }),
    solidMaterial({ id: ID.table, edge: 2, tone: [0.5, 0.92, 1.36], kind: 'WOOD', spec: 0.3 }));
  // ---- 가로 버팀쇠와 둥근 못
  const iron = (x: number, y: number, z: number) => {
    const ax = Math.abs(x) - 0.515, dz = z - CZ;
    const band = Math.max(box(ax, y + 0.022, dz, 0.021, 0.030, HZ + 0.006, 0.004), -box(ax, y + 0.0315, dz, 0.05, 0.0315, HZ - 0.001));
    const k = Math.round(dz / pw - 0.5) + 0.5, nz = dz - Math.max(-2.5, Math.min(2.5, k)) * pw;
    const nail = Math.hypot(ax, (y - 0.007) * 1.5, nz) - 0.0105;
    return smin(band, nail, 0.004) + (vnoise(x * 60, z * 60, 8) - 0.5) * 0.0016;
  };
  add(root, model('ironR', iron, { min: [0.485, -0.06, CZ - HZ - 0.02], max: [0.545, 0.022, CZ + HZ + 0.02], cell: [0.005, 0.005, 0.0075], aoScale: 0.02 }), solidMaterial({ id: ID.iron, edge: 1, tone: [0.4, 1.1, 2.7], kind: 'METAL', spec: 0.9 }));
  const mirror = model('ironL', iron, { min: [-0.545, -0.06, CZ - HZ - 0.02], max: [-0.485, 0.022, CZ + HZ + 0.02], cell: [0.005, 0.005, 0.0075], aoScale: 0.02 });
  add(root, mirror, (root.children[1] as THREE.Mesh).material as THREE.Material);
  // ---- 다리: 깎아 만든 굵은 기둥 두 쌍과 발받침
  const leg = lathe([[0, 0], [0.050, 0], [0.050, -0.05], [0.032, -0.075], [0.036, -0.10], [0.062, -0.20], [0.066, -0.27], [0.040, -0.40], [0.034, -0.43], [0.052, -0.455], [0.052, -0.50], [0.04, -0.52], [0.045, -0.62], [0, -0.62]]);
  const legs = (x: number, y: number, z: number) => {
    const ax = x - 0.40, az = Math.abs(z - CZ) - 0.33, Y = y + TH;
    let d = leg(Math.hypot(ax, az), Y);
    d = smin(d, box(ax, Y + 0.60, z - CZ, 0.045, 0.045, 0.46, 0.02), 0.03);
    d = smin(d, box(ax, Y + 0.012, z - CZ, 0.04, 0.03, 0.44, 0.01), 0.02);
    return d + (vnoise(x * 30 + z * 10, y * 12, 4) - 0.5) * 0.004;
  };
  const lg = model('legs', legs, { min: [0.32, GROUND - 0.02, CZ - 0.5], max: [0.48, -TH + 0.004, CZ + 0.5], cell: [0.016, 0.02, 0.018], aoScale: 0.06 });
  const lm = solidMaterial({ id: ID.table, edge: 2, tone: [0.5, 1.05, 1.9], kind: 'WOOD' });
  add(root, lg, lm); add(root, lg, lm).position.x = -0.8;
  return root;
}

/** 칸 하나: 어느 묶음의 몇 번째인지와 제자리 */
export interface Tile { im: THREE.InstancedMesh; k: number; m: THREE.Matrix4 }
export function makeBoard() {
  const root = new THREE.Group(), R = rng(31), IN = SQ * 4;
  // ---- 틀: 안팎으로 턱을 준 한 덩어리 돌
  const frame = (x: number, y: number, z: number) => {
    const a = Math.max(Math.abs(x), Math.abs(z)), c = Math.min(Math.abs(x), Math.abs(z));
    const m = (IN + FRAME) / 2;
    let d = box(x, y - 0.017, z, FRAME, 0.021, FRAME, 0.005);
    d = smax(d, -box(x, y - 0.045, z, IN + 0.0012, 0.03, IN + 0.0012, 0.002), 0.003);
    d = smax(d, -(Math.hypot(a - m - 0.009, (y - 0.0385) * 1.2) - 0.0032), 0.002);          // 테두리 홈 두 줄
    d = smax(d, -(Math.hypot(a - m + 0.009, (y - 0.0385) * 1.2) - 0.0026), 0.002);
    d = smin(d, box(Math.abs(x) - m, y - 0.022, Math.abs(z) - m, 0.0205, 0.0215, 0.0205, 0.005), 0.003); // 모서리 받침돌
    d = smax(d, -(Math.abs(Math.hypot(Math.abs(x) - m, Math.abs(z) - m) - 0.0105) + Math.abs(y - 0.0445) * 0.9 - 0.0024), 0.0015);
    return d + (vnoise(x * 45 + y * 30, z * 45, 7) - 0.5) * 0.0022 * (c > 0 ? 1 : 1);
  };
  const g = FRAME + 0.008;
  add(root, model('frame', frame, { min: [-g, -0.008, -g], max: [g, 0.05, g], cell: [0.0052, 0.0048, 0.0052], aoScale: 0.014 }), solidMaterial({ id: ID.frame, edge: 2, tone: [0.5, 1.0, 1.95], kind: 'STONE', spec: 0.5 }));
  // ---- 칸 64개: 이가 나간 돌 타일. 칸마다 높이와 기울기가 아주 조금 다르다
  const V = 6, geos = Array.from({ length: V }, (_, v) => {
    const chips = Array.from({ length: 2 }, () => { const e = (R() * 2 - 1) * SQ * 0.45, s = R() < 0.5 ? -1 : 1, r = 0.003 + R() * 0.0045; return R() < 0.5 ? [e, s * SQ * 0.5, r] : [s * SQ * 0.5, e, r]; });
    const h = SQ / 2 - 0.0011;
    return model('tile' + v, (x, y, z) => {
      let d = box(x, y + 0.010, z, h, 0.010, h, 0.0022);
      for (const c of chips) d = smax(d, -(Math.hypot(x - c[0], y * 1.4, z - c[1]) - c[2]), 0.0012);
      return d + (vnoise(x * 120 + v * 9, z * 120, 3) - 0.5) * 0.0006;
    }, { min: [-0.032, -0.023, -0.032], max: [0.032, 0.004, 0.032], cell: [0.0064, 0.0054, 0.0064], aoScale: 0.006 });
  });
  const mats = [solidMaterial({ id: ID.square, edge: 0, tone: [0.6, 0.98, 1.25], kind: 'STONE', spec: 0.55 }), solidMaterial({ id: ID.square, edge: 0, tone: [1.6, 2.9, 3.7], kind: 'STONE', spec: 0.3 })];
  const slots: { f: number; r: number }[][] = Array.from({ length: V * 2 }, () => []);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) slots[((R() * V) | 0) + ((f + r) % 2 ? V : 0)].push({ f, r });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), tiles: Tile[] = [];
  slots.forEach((l, i) => {
    if (!l.length) return;
    const geo = geos[i % V].clone(), im = new THREE.InstancedMesh(geo, mats[i < V ? 0 : 1], l.length), it = new Float32Array(l.length * 2);
    l.forEach((s, k) => {
      const p = squarePos(s.f, s.r); p.y += (R() - 0.5) * 0.0014; E.set((R() - 0.5) * 0.018, ((R() * 4) | 0) * (Math.PI / 2), (R() - 0.5) * 0.018);
      im.setMatrixAt(k, M.compose(p, Q.setFromEuler(E), new THREE.Vector3(1, 1, 1))); tiles[s.f + s.r * 8] = { im, k, m: M.clone() }; it.set([(R() - 0.5) * 0.26, s.f + s.r * 8 + R()], k * 2);
    });
    geo.setAttribute('iTone', new THREE.InstancedBufferAttribute(it, 2)); im.layers.enable(1); im.frustumCulled = false; root.add(im);
  });
  root.userData.tiles = tiles; return root;
}

/** 탁자에 얼어붙은 눈더미 */
export function makeDrifts() {
  const root = new THREE.Group(), mat = solidMaterial({ id: ID.drift, edge: 1, tone: [3.0, 4.1, 5], kind: 'SNOW' });
  const blobs: [number, number, number, number, number][] = [ // x, z, 반지름x, 반지름z, 높이
    [-0.53, -0.40, 0.13, 0.12, 0.030], [-0.36, -0.46, 0.12, 0.055, 0.018], [-0.57, -0.24, 0.05, 0.10, 0.016],
    [0.55, -0.44, 0.10, 0.075, 0.022], [0.12, -0.485, 0.11, 0.030, 0.011], [0.57, 0.18, 0.05, 0.15, 0.018], [-0.56, 0.42, 0.07, 0.12, 0.022], [0.44, 0.59, 0.16, 0.05, 0.020]];
  for (const [bx, bz, rx, rz, h] of blobs) {
    const f = (x: number, y: number, z: number) => {
      const w = 1 + (vnoise(x * 28, z * 28, 2) - 0.5) * 0.7 + (vnoise(x * 70, z * 70, 4) - 0.5) * 0.25;
      const q = Math.hypot((x - bx) / rx, (z - bz) / rz) / w;
      const top = h * Math.sqrt(Math.max(0, 1 - q * q)) * (0.75 + 0.5 * vnoise(x * 20, z * 20, 6));
      const over = Math.max(Math.abs(x) - HX - 0.004, Math.abs(z - CZ) - HZ - 0.004);
      return Math.max((y - top) * 0.6, -(y + 0.004), over, (q - 1) * Math.min(rx, rz) * 0.6);
    };
    add(root, model('drift' + bx + '_' + bz, f, { min: [bx - rx * 1.4, -0.008, bz - rz * 1.4], max: [bx + rx * 1.4, h * 1.4, bz + rz * 1.4], cell: [0.0085, 0.0045, 0.0085], aoScale: 0.012 }), mat);
  }
  return root;
}

const FLAME_V = `out vec2 vU; uniform float uTime,uSeed,uLit; void main(){ vU=uv*2.-1.;
  vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  up=normalize(mix(vec3(0.,1.,0.),up,.65));
  float f=1.+.09*sin(uTime*11.+uSeed)+.06*sin(uTime*23.7+uSeed*2.);
  vec3 p=c+r*position.x*uLit+up*position.y*f*uLit; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
/** 심지 끝에서 타는 불꽃. lit 로 크기를 바꾼다 */
export function makeFlame(seed: number, lit: { value: number }) {
  const fg = new THREE.PlaneGeometry(0.030, 0.056); fg.translate(0, 0.021, 0);
    const flame = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, uSeed: { value: seed }, uLit: lit }, vertexShader: FLAME_V,
      fragmentShader: GOUT + `in vec2 vU; uniform float uSeed; void main(){ vec2 p=vU; float t=(p.y+1.)*.5;
        p.x+=(texture(tNoise,vec2(uSeed,uTime*.23-t*.12)).r-.5)*.95*t*t; 
        float w=.60*sqrt(max(t,0.))*pow(max(1.-t,0.),.85)*1.55; float d=abs(p.x)-w; if(d>0.||t>.985) discard;
        float core=smoothstep(.0,.30,-d)*smoothstep(1.,.35,t); emit(t<.10?2.6:4.+1.2*core,1.,22.,0.,vec3(0.)); }`,
    }));
  return flame;
}
export class Candle {
  readonly group = new THREE.Group();
  private flame: THREE.Mesh; private lit = { value: 0 }; target = 0;
  private h: number;
  constructor(readonly index: 0 | 1, x: number, z: number, h: number, seed: number) {
    this.h = h; const g = this.group; g.position.set(x, 0, z);
    // 놋쇠 받침: 접시, 허리, 심지 컵까지 한 덩어리 + 손잡이 고리
    const prof = lathe([[0, 0], [0.036, 0], [0.041, 0.004], [0.043, 0.010], [0.039, 0.0095], [0.034, 0.006], [0.016, 0.007], [0.013, 0.013], [0.018, 0.018], [0.0185, 0.028], [0.0155, 0.030], [0, 0.030]]);
    const holder = (X: number, Y: number, Z: number) => {
      const r = Math.hypot(X, Z), a = Math.atan2(X, Z);
      const ring = Math.hypot(Math.hypot(X - 0.052, Y - 0.010) - 0.0095, Z) - 0.0026;
      return smin(prof(r * (1 + 0.02 * Math.cos(a * 8)), Y), ring, 0.004);
    };
    add(g, model('holder', holder, { min: [-0.047, -0.003, -0.047], max: [0.068, 0.034, 0.047], cell: [0.0025, 0.0022, 0.0025], aoScale: 0.012 }), solidMaterial({ id: ID.brass, edge: 1, tone: [0.4, 1.5, 3.2], kind: 'METAL', spec: 1.2 }));
    // 밀랍: 흘러내려 굳은 촛농과 움푹 팬 윗면
    const drips = Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * 6.283 + vnoise(i * 3.3, seed, 1), l: 0.35 + 0.65 * vnoise(i * 7.1, seed, 2), w: 0.0022 + 0.0016 * vnoise(i * 5, seed, 3) }));
    const wax = (X: number, Y: number, Z: number) => {
      const r = Math.hypot(X, Z), rr = 0.0118 + 0.0012 * (vnoise(Y * 60, seed, 4) - 0.5), rim = h - 0.006 * vnoise(Math.atan2(X, Z) * 1.1 + 4, seed, 9);
      let d = smax(r - rr, Math.max(Y - rim, 0.024 - Y), 0.003);
      for (const p of drips) {
        const cx = Math.sin(p.a) * (rr + 0.0005), cz = Math.cos(p.a) * (rr + 0.0005), y0 = h - 0.004, y1 = h - 0.004 - (h - 0.03) * p.l, yy = Math.max(y1, Math.min(y0, Y));
        const bulge = p.w * (1 + 0.7 * Math.exp(-(((yy - y1) / 0.005) ** 2)));
        d = smin(d, Math.hypot(X - cx, Y - yy, Z - cz) - bulge, 0.0025);
      }
      return smax(d, -(Math.hypot(X, (Y - h - 0.001) * 1.3, Z) - 0.0085), 0.0025);
    };
    const wm = solidMaterial({ id: ID.wax, edge: 1, tone: [2.2, 3.5, 4.9], kind: 'WAX', spec: 0.4 });
    const wg = model('wax' + index, wax,  { min: [-0.019, 0.02, -0.019], max: [0.019, h + 0.006, 0.019], cell: [0.0021, 0.0032, 0.0021], aoScale: 0.008 });
    add(g, wg, wm);
    const wick = (X: number, Y: number, Z: number) => { const t = Math.max(0, Math.min(1, (Y - h + 0.008) / 0.015)), cx = 0.0035 * t * t; return Math.hypot(X - cx, Math.max(0, Math.abs(Y - h) - 0.0075), Z) - 0.0013; };
    add(g, model('wick' + index, wick,  { min: [-0.004, h - 0.011, -0.004], max: [0.007, h + 0.011, 0.004], cell: [0.0011, 0.002, 0.0011] }), solidMaterial({ id: ID.iron, edge: 0, tone: [0, 0, 0.6], kind: 'METAL' }));
    this.flame = makeFlame(seed, this.lit);
    this.flame.position.y = h + 0.009; g.add(this.flame);
  }
  setLit(on: boolean, now = false) { this.target = on ? 1 : 0; if (now) this.lit.value = this.target; }
  readonly flamePos = new THREE.Vector3();
  update(t: number, dt: number, storm: number) {
    this.lit.value += (this.target - this.lit.value) * (1 - Math.exp(-dt * 7));
    const L = this.lit.value; this.flame.visible = L > 0.02;
    const fl = 1 + 0.06 * Math.sin(t * 9.1 + this.index * 3) + 0.05 * Math.sin(t * 17.3) + storm * 0.25 * Math.sin(t * 31);
    this.flamePos.copy(this.group.position); this.flamePos.y += this.h + 0.035;
    shared.uCandleP.value[this.index].copy(this.flamePos); shared.uCandleI.value[this.index] = L * 1.35 * fl;
    return L * fl;
  }
}
