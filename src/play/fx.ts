import * as THREE from 'three';
import { GOUT, ID, shared } from '../render/shared';
import { solidMaterial } from '../render/solid';
import { BOARD_TOP, FRAME } from '../scene/table';
import type { PieceModels } from '../scene/pieces';
/** 타격의 물리: 시간 멈춤, 흔들림, 눈가루, 파편, 빛줄기 */
export const pieceMat = (side: number, id: number) => solidMaterial(side > 0 ? { id, edge: 2, tone: [1.8, 4.0, 5], kind: 'PIECE', spec: 0.6, grain: 0.9, carve: 1.5 } : { id, edge: 2, tone: [0.15, 0.85, 2.1], kind: 'PIECE', spec: 0.9, carve: 0.5 });
interface Body { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; r: number; rest: number; age: number; still: boolean; gone: number; whole: boolean; /** 처음 크기 */ k?: number }
const NP = 900, R = (a = 1, b = -a) => b + (a - b) * Math.random();
/** 용수철은 저절로 0이 되지 않는다. 눈에 안 보일 만큼 잦아들면 멈춰서, 그림자를 다시 그리지 않아도 되게 한다 */
export function calm<K extends string>(o: { [k in K]: number }, x: K, v: K, eps: number) { if (Math.abs(o[x]) < eps && Math.abs(o[v]) < eps * 40) o[x] = o[v] = 0; }
export class Fx {
  /** 게임 시간의 빠르기. 0 이면 멈춤 */ scale = 1; private stopT = 0; private slowT = 0; private slowK = 1;
  /** 카메라 흔들림(m, rad) */ readonly shake = new THREE.Vector3(); shakeOn = true; private amp = 0; private st = 0;
  /** 보드의 눌림 */ readonly jolt = { y: 0, rx: 0, rz: 0, vy: 0, vx: 0, vz: 0 };
  /** 산비탈처럼 바닥이 고르지 않을 때의 높이 */ floor: ((x: number, z: number) => number) | null = null; readonly group = new THREE.Group(); private bodies: Body[] = []; private mats: Record<string, THREE.Material>;
  private pp = new Float32Array(NP * 3); private pv = new Float32Array(NP * 3); private pl = new Float32Array(NP); private ps = new Float32Array(NP); private pi = 0; private pts: THREE.Points; dust = 1;
  private streaks: { m: THREE.Mesh; t: number; life: number }[] = []; onTick?: (strength: number) => void;
  constructor(private models: PieceModels) {
    this.mats = { 1: pieceMat(1, ID.debris), '-1': pieceMat(-1, ID.debris + 1) };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('sz', new THREE.BufferAttribute(this.ps, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...shared, uPx: { value: 600 } }, vertexShader: 'in float sz; uniform float uPx; void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(floor(uPx*.0042*sz/-v.z+.5),1.,5.); if(sz<=0.||-v.z<.09) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: GOUT + 'void main(){ emit(5.,0.,20.,0.,vec3(0.)); }' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 61; this.group.add(this.pts);
  }
  stop(sec: number) { this.stopT = Math.max(this.stopT, sec); }
  slow(k: number, sec: number) { this.slowK = k; this.slowT = sec; }
  /** 실제 시간 dt 로 멈춤과 느림을 풀어 이번 프레임의 게임 시간을 돌려준다 */
  time(dt: number) { let s = 1; if (this.stopT > 0) { this.stopT -= dt; s = 0.0; } else if (this.slowT > 0) { this.slowT -= dt; s = this.slowT > 0.12 ? this.slowK : this.slowK + (1 - this.slowK) * (1 - Math.max(0, this.slowT) / 0.12); } this.scale = s; return dt * s; }
  kick(a: number) { this.amp = Math.min(0.02, Math.max(this.amp, a)); }
  /** 보드를 (x,z) 에서 내려친다 */
  slam(x: number, z: number, k: number) { const j = this.jolt; j.vy -= 0.16 * k; j.vx += z * 1.6 * k; j.vz -= x * 1.6 * k; this.kick(0.0016 * k);
    for (const b of this.bodies) { const p = b.m.position; if (b.gone || p.y < BOARD_TOP - 0.01 || Math.max(Math.abs(p.x), Math.abs(p.z)) > FRAME) continue; b.still = false; const l = Math.hypot(p.x, p.z) || 1; b.v.set((p.x / l) * R(0.55, 0.25) * k, R(0.7, 0.35) * Math.min(1.6, k), (p.z / l) * R(0.55, 0.25) * k); b.w.set(R(12), R(12), R(12)); } }
  /** 보드 위에 남은 파편을 바깥으로 쓸어낸다. 칸이 읽혀야 하므로 몇 조각만 남긴다 */
  sweep(near: THREE.Vector3) { let left = 3; for (const b of this.bodies) { const p = b.m.position; if (b.gone || Math.max(Math.abs(p.x), Math.abs(p.z)) > FRAME) continue; if (left > 0 && b.r < 0.007 && p.distanceTo(near) > 0.05) { left--; continue; } const l = Math.hypot(p.x, p.z) || 1, out = (FRAME + 0.03 - Math.max(Math.abs(p.x), Math.abs(p.z))) * 1.9 + 0.12; b.still = false; b.rest = 0; b.v.set((p.x / l) * out + R(0.06), 0.62 + Math.random() * 0.25, (p.z / l) * out + R(0.06)); b.w.set(R(12), R(12), R(12)); } }
  snow(p: THREE.Vector3, n: number, out: number, up: number, size = 1, dir?: THREE.Vector3) { n = Math.ceil(n * 1.5 * this.dust); for (let k = 0; k < n; k++) { const i = (this.pi = (this.pi + 1) % NP), a = Math.random() * 6.283, s = out * (0.35 + 0.65 * Math.random()); this.pp.set([p.x + Math.sin(a) * 0.016, p.y + 0.002 + Math.random() * 0.006, p.z + Math.cos(a) * 0.016], i * 3); this.pv.set([Math.sin(a) * s + (dir ? dir.x * s : 0), up * Math.random(), Math.cos(a) * s + (dir ? dir.z * s : 0)], i * 3); this.pl[i] = 0.35 + Math.random() * 0.6; this.ps[i] = size * (0.6 + Math.random() * 0.9); } }
  /** 기물을 파편으로. push 는 파편마다 처음 속도를 정한다 */
  shatter(type: number, side: number, at: THREE.Vector3, q: THREE.Quaternion, push: (c: THREE.Vector3, i: number) => THREE.Vector3, spin = 14) {
    for (const [i, s] of this.models.shards[type].entries()) { const m = new THREE.Mesh(s.geo, this.mats[side]); m.layers.enable(1); m.frustumCulled = false; const c = s.c.clone().applyQuaternion(q); m.position.copy(at).add(c); m.quaternion.copy(q); this.group.add(m); this.bodies.push({ m, v: push(c, i), w: new THREE.Vector3(R(spin), R(spin), R(spin)), r: s.r * 0.62, rest: 0, age: 0, still: false, gone: 0, whole: false }); }
    this.trim();
  }
  /** 물건이 부서져 튄다 */
  burst(geos: THREE.BufferGeometry[], mat: THREE.Material, at: THREE.Vector3, n: number, speed: number, up = 0.5, size = 1) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geos[(Math.random() * geos.length) | 0], mat), a = Math.random() * 6.283, s = speed * (0.3 + 0.7 * Math.random()), k = size * (0.55 + 0.6 * Math.random()); m.layers.enable(1); m.frustumCulled = false; m.scale.setScalar(k); m.position.copy(at).add(new THREE.Vector3(R(0.012), R(0.008), R(0.012))); m.quaternion.setFromEuler(new THREE.Euler(R(3), R(3), R(3))); this.group.add(m); this.bodies.push({ m, v: new THREE.Vector3(Math.sin(a) * s, up * (0.3 + Math.random()), Math.cos(a) * s), w: new THREE.Vector3(R(16), R(16), R(16)), r: 0.0035 * k, rest: 0, age: 0, still: false, gone: 0, whole: false, k }); } this.trim(); }
  /** 기물이 통째로 넘어져 떨어진다 */
  topple(geo: THREE.BufferGeometry, side: number, at: THREE.Vector3, v: THREE.Vector3) { const m = new THREE.Mesh(geo, this.mats[side]); m.layers.enable(1); m.position.copy(at); this.group.add(m); this.bodies.push({ m, v, w: new THREE.Vector3(v.z * 14, R(2), -v.x * 14), r: 0.012, rest: 0, age: 0, still: false, gone: 0, whole: true }); }
  private trim() { const live = this.bodies.filter((b) => !b.gone); for (let i = 0; i < live.length - 46; i++) live[i].gone = 0.001; const on = live.filter((b) => b.still && b.m.position.y > BOARD_TOP - 0.005); for (let i = 0; i < on.length - 7; i++) on[i].gone = 0.001; }
  clear() { for (const b of this.bodies) this.group.remove(b.m); this.bodies = []; }
  /** 빛줄기/베기: 점들을 잇는 가늘어지는 띠 */
  streak(pts: THREE.Vector3[], width: number, life: number, eye: THREE.Vector3) {
    const n = pts.length, P = new Float32Array(n * 6), U = new Float32Array(n * 4), I: number[] = [];
    pts.forEach((p, i) => { const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), s = d.cross(eye.clone().sub(p)).normalize().multiplyScalar(width); P.set([p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z], i * 6); U.set([i / (n - 1), -1, i / (n - 1), 1], i * 4); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, uT: { value: 0 } }, vertexShader: 'out vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: GOUT + 'in vec2 vU; uniform float uT; void main(){ float head=smoothstep(0.,.22,uT), x=vU.x; float w=sin(clamp(x,0.,1.)*3.1416)*(1.-uT*uT); float tail=smoothstep(uT*1.2-.35,uT*1.2+.05,x); if(x>head*1.02||abs(vU.y)>w*tail) discard; emit(5.,0.,33.,0.,vec3(0.)); }' }));
    m.frustumCulled = false; this.group.add(m); this.streaks.push({ m, t: 0, life });
  }
  /** dt 게임 시간, real 실제 시간 */
  update(dt: number, real: number, px: number) {
    this.st += real; const s = this.shakeOn ? this.amp : 0; this.shake.set(Math.sin(this.st * 71) * s, Math.sin(this.st * 83 + 1) * s, Math.sin(this.st * 59 + 2) * s * 0.7); this.amp *= Math.exp(-real * 9);
    for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 1 / 240) { const h = Math.min(left, 1 / 240), j = this.jolt; j.vy += (-j.y * 2600 - j.vy * 34) * h; j.vx += (-j.rx * 2200 - j.vx * 30) * h; j.vz += (-j.rz * 2200 - j.vz * 30) * h; j.y += j.vy * h; j.rx += j.vx * h; j.rz += j.vz * h; }
    calm(this.jolt, 'y', 'vy', 2e-5); calm(this.jolt, 'rx', 'vx', 5e-5); calm(this.jolt, 'rz', 'vz', 5e-5);
    for (let i = 0; i < NP; i++) { if (this.pl[i] <= 0) continue; const a = i * 3; this.pl[i] -= dt; if (this.pl[i] <= 0) { this.ps[i] = 0; continue; } const d = Math.exp(-dt * 3.2); this.pv[a] = this.pv[a] * d - 0.10 * dt; this.pv[a + 1] = this.pv[a + 1] * d - 1.5 * dt; this.pv[a + 2] *= d; for (let k = 0; k < 3; k++) this.pp[a + k] += this.pv[a + k] * dt; const fl = Math.max(Math.abs(this.pp[a]), Math.abs(this.pp[a + 2])) < FRAME ? (this.floor ? this.floor(this.pp[a], this.pp[a + 2]) : BOARD_TOP) + 0.001 : 0.001; if (this.pp[a + 1] < fl) { this.pp[a + 1] = fl; this.pv[a + 1] = 0; this.pv[a] *= 0.8; this.pv[a + 2] *= 0.8; } }
    this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.sz.needsUpdate = true; (this.pts.material as THREE.ShaderMaterial).uniforms.uPx.value = px;
    const q = new THREE.Quaternion(), ax = new THREE.Vector3(); for (const b of this.bodies) {
      if (b.gone) { b.gone += dt; b.m.scale.setScalar(Math.max(0.001, 1 - b.gone * 2.5) * (b.k ?? 1)); continue; } b.age += dt; if (b.still) continue; const p = b.m.position; b.v.y -= 6.2 * dt; p.addScaledVector(b.v, dt); const w = b.w.length(); if (w > 0.01) b.m.quaternion.premultiply(q.setFromAxisAngle(ax.copy(b.w).divideScalar(w), w * dt));
      const on = Math.max(Math.abs(p.x), Math.abs(p.z)) < FRAME, tb = Math.abs(p.x) < 0.60 && p.z > -0.50 && p.z < 0.62, fl = (on ? (this.floor ? this.floor(p.x, p.z) : BOARD_TOP) : tb ? 0 : -9) + b.r;
      if (p.y < fl && p.y > fl - 0.05) { p.y = fl; const hit = -b.v.y; if (hit > 0.25) { this.onTick?.(Math.min(1, hit * 0.7)); if (hit > 0.6) this.snow(p, 3, 0.15, 0.3, 0.7); } b.v.y = hit > 0.14 ? hit * 0.34 : 0; const f = Math.exp(-dt * (hit > 0.14 ? 30 : 7)); b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(hit > 0.14 ? 0.62 : Math.exp(-dt * 11)); if (b.v.lengthSq() < 0.0009 && b.w.lengthSq() < 0.4) { b.rest += dt; if (b.rest > 0.1) { b.still = true; this.trim(); } } else b.rest = 0; }
      if (p.y < -0.9) b.gone = 1; }
    this.bodies = this.bodies.filter((b) => { if (b.gone > 0.4) { this.group.remove(b.m); return false; } return true; });
    this.streaks = this.streaks.filter((k) => { k.t += Math.max(dt, real * 0.25) / k.life; ((k.m.material as THREE.ShaderMaterial).uniforms.uT.value = Math.min(1, k.t)); if (k.t >= 1) { this.group.remove(k.m); k.m.geometry.dispose(); (k.m.material as THREE.Material).dispose(); return false; } return true; });
  }
  get count() { return this.bodies.length; }
}
