import * as THREE from 'three';
import { rng } from '../render/noise';
import { solidMaterial } from '../render/solid';
import { BOARD_TOP, FRAME, SQ, squarePos, type Tile } from './table';
import type { PeakModels } from './peak';
/** 체스판이 산이 된다. 칸마다 돌기둥을 타고 솟고, 길이 아닌 칸에는 눈과 나무가 앉는다. 판을 두는 동안에는 바람에 쌓이는 눈결과 무너질 칸의 떨림을 맡는다 */
const clamp = (t: number) => Math.max(0, Math.min(1, t)), ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); }, back = (t: number) => { t = clamp(t) - 1; return 1 + 2.1 * t * t * t + 1.1 * t * t; };
interface Move { a: number; b: number; t: number; d: number; up: boolean; hit?: () => void }
export class Relief {
  readonly group = new THREE.Group(); /** 칸이 솟은 높이 */ readonly y = new Float32Array(64); private mv: (Move | null)[] = new Array(64).fill(null); private shake = new Float32Array(64); private shakeTo = new Float32Array(64);
  private cap = new Float32Array(64); private capTo = new Float32Array(64); private dr = new Float32Array(64); private drTo = new Float32Array(64); private tree = new Float32Array(64); private treeTo = new Float32Array(64);
  private pillars: THREE.InstancedMesh[]; private caps: THREE.InstancedMesh[]; private drifts: THREE.InstancedMesh[]; private firs: THREE.InstancedMesh[]; private spin: number[]; private size: number[]; private dirty = true; private live = false;
  constructor(private tiles: Tile[], P: PeakModels) {
    const R = rng(71), inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const geo = g.clone(), im = new THREE.InstancedMesh(geo, m, n), it = new Float32Array(n * 2); for (let i = 0; i < n; i++) { it[i * 2] = (R() - 0.5) * 0.4; it[i * 2 + 1] = i + R(); } geo.setAttribute('iTone', new THREE.InstancedBufferAttribute(it, 2)); im.layers.enable(1); im.frustumCulled = false; im.visible = false; im.renderOrder = 5; this.group.add(im); return im; };
    const rock = solidMaterial({ id: 17, edge: 2, tone: [0.1, 0.95, 2.5], kind: 'STONE', spec: 0.3 }), snow = solidMaterial({ id: 18, edge: 2, tone: [2.6, 4.0, 5], kind: 'SNOW' }), wood = solidMaterial({ id: 19, edge: 2, tone: [0.3, 2.3, 5], kind: 'PIECE', carve: 1.2 });
    this.pillars = P.pillars.map((g) => inst(g, rock, 22)); this.caps = P.caps.map((g) => inst(g, snow, 32)); this.drifts = P.caps.map((g) => inst(g, solidMaterial({ id: 18, edge: 1, tone: [2.8, 4.2, 5], kind: 'SNOW' }), 32)); this.firs = P.firs.map((g) => inst(g, wood, 32));
    this.spin = Array.from({ length: 64 }, () => R() * 6.283); this.size = Array.from({ length: 64 }, () => 0.8 + 0.35 * R());
  }
  /** 칸 윗면의 높이 */ top(q: number) { return BOARD_TOP + this.y[q]; }
  at(q: number) { const p = squarePos(q & 7, q >> 3); p.y += this.y[q]; return p; }
  /** 이 자리의 바닥 높이. 파편과 눈가루가 산비탈에 내려앉는다 */
  floor(x: number, z: number) { if (Math.max(Math.abs(x), Math.abs(z)) >= FRAME) return 0; const f = Math.floor(x / SQ + 4), r = Math.floor(4 - z / SQ); return BOARD_TOP + (f < 0 || f > 7 || r < 0 || r > 7 ? 0 : this.y[f + r * 8]); }
  /** 칸을 h 로 옮긴다. wait 뒤에 d 초 동안 */
  lift(q: number, h: number, wait: number, d: number, hit?: () => void) { this.mv[q] = { a: this.y[q], b: h, t: -wait, d, up: h > this.y[q], hit }; this.live = true; }
  cover(q: number, k: number) { this.capTo[q] = k; this.live = true; } plant(q: number, k: number) { this.treeTo[q] = k; this.live = true; }
  /** 눈결이 쌓인 정도, 떨리는 정도 */ dust(q: number, k: number) { if (this.drTo[q] !== k) { this.drTo[q] = k; this.live = true; } } tremble(q: number, k: number) { if (this.shakeTo[q] !== k) { this.shakeTo[q] = k; this.live = true; } }
  get moving() { return this.mv.some((m) => m); }
  /** 연출 없이 바로 그 모양으로 */
  settle() { for (let q = 0; q < 64; q++) { const m = this.mv[q]; if (m) { this.y[q] = m.b; this.mv[q] = null; } this.cap[q] = this.capTo[q]; this.tree[q] = this.treeTo[q]; this.dr[q] = this.drTo[q]; this.shake[q] = this.shakeTo[q]; } this.dirty = true; }
  /** 평평한 체스판으로 */
  flat() { for (let q = 0; q < 64; q++) { this.mv[q] = null; this.y[q] = this.capTo[q] = this.treeTo[q] = this.drTo[q] = this.shakeTo[q] = 0; } this.settle(); }
  update(dt: number, time: number) {
    if (!this.live && !this.dirty) return; let busy = false; const e = 1 - Math.exp(-dt * 7), go = (a: Float32Array, b: Float32Array, q: number) => { const d = b[q] - a[q]; if (!d) return; busy = true; a[q] = Math.abs(d) < 0.004 ? b[q] : a[q] + d * e; };
    for (let q = 0; q < 64; q++) { const m = this.mv[q]; if (m) { busy = true; m.t += dt; if (m.t > 0) { const k = m.t / m.d; this.y[q] = m.a + (m.b - m.a) * (m.up ? back(k) : ease(k)); if (k > 0.55 && m.hit) { m.hit(); m.hit = undefined; } if (k >= 1) { this.y[q] = m.b; this.mv[q] = null; } } } go(this.cap, this.capTo, q); go(this.tree, this.treeTo, q); go(this.dr, this.drTo, q); go(this.shake, this.shakeTo, q); if (this.shake[q]) busy = true; }
    this.live = busy; this.dirty = false; this.write(time);
  }
  private write(time: number) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), T = new THREE.Matrix4(), np = [0, 0, 0], nc = [0, 0], nf = [0, 0], nd = [0, 0]; const seen = new Set<THREE.InstancedMesh>();
    for (let q = 0; q < 64; q++) {
      const t = this.tiles[q], k = this.shake[q], j = k ? k * (0.0009 * Math.sin(time * 47 + q * 3) - 0.0016) : 0, y = this.y[q] + j; T.copy(t.m); if (k) T.multiply(M.makeRotationFromEuler(new THREE.Euler(k * 0.022 * Math.sin(time * 41 + q), 0, k * 0.022 * Math.sin(time * 37 + q * 2)))); T.elements[13] = t.m.elements[13] + y; t.im.setMatrixAt(t.k, T); seen.add(t.im);
      const p = this.at(q); if (this.y[q] > 0.0006) { const v = (q * 5 + (q >> 3)) % 3; if (np[v] < 22) this.pillars[v].setMatrixAt(np[v]++, M.compose(S.set(p.x, p.y - 0.0125, p.z).clone(), Q.setFromAxisAngle(Y, ((q * 7) % 4) * Math.PI / 2), new THREE.Vector3(1, 1, 1))); }
      if (this.cap[q] > 0.01) { const v = q & 1, c = this.cap[q]; this.caps[v].setMatrixAt(nc[v]++, M.compose(p.clone(), Q.setFromAxisAngle(Y, ((q * 3) % 4) * Math.PI / 2), new THREE.Vector3(0.70 + 0.30 * Math.min(1, c), c, 0.70 + 0.30 * Math.min(1, c)))); }
      if (this.dr[q] > 0.01) { const c = this.dr[q], v = q & 1; this.drifts[v].setMatrixAt(nd[v]++, M.compose(p.clone(), Q.setFromAxisAngle(Y, ((q * 3) % 4) * Math.PI / 2), new THREE.Vector3(0.50 + 0.38 * c, 0.10 + 0.42 * c, 0.50 + 0.38 * c))); }
      if (this.tree[q] > 0.01) { const v = (q * 3 + (q >> 2)) & 1, c = this.tree[q] * this.size[q]; if (nf[v] < 32) this.firs[v].setMatrixAt(nf[v]++, M.compose(p.clone().add(new THREE.Vector3(0.008 * Math.sin(this.spin[q] * 3), 0.006 * this.cap[q], 0.008 * Math.cos(this.spin[q] * 5))), Q.setFromAxisAngle(Y, this.spin[q]), new THREE.Vector3(c, c * (0.8 + 0.2 * c), c))); }
    }
    for (const im of seen) im.instanceMatrix.needsUpdate = true; const end = (im: THREE.InstancedMesh, n: number) => { if (im.count !== n || n) im.instanceMatrix.needsUpdate = true; im.count = n; im.visible = n > 0; };
    this.pillars.forEach((m, i) => end(m, np[i])); this.caps.forEach((m, i) => end(m, nc[i])); this.firs.forEach((m, i) => end(m, nf[i])); this.drifts.forEach((m, i) => end(m, nd[i]));
  }
}
