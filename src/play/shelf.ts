import * as THREE from 'three';
import { GOUT, shared } from '../render/shared';
import { solidMaterial } from '../render/solid';
import { BELL, thingMaterial, type ThingModels } from '../scene/things';
import { BOARD_TOP, SQ } from '../scene/table';
import { MATCH, NEEDLE } from '../game/items';
import { clamp01, smooth, type V3T } from './motion';
import { NEEDLE_GRIP, STICK_GRIP, STICK_REST, turnQ, type Spot, type Turn } from './uses';
/** 탁자 위의 물건들: 놓인 자리, 들림, 떨어져 놓이기, 그리고 왕과 나의 자리 */
const Y = new THREE.Vector3(0, 1, 0);
type U = THREE.ShaderMaterial['uniforms'];
export class Thing {
  readonly g = new THREE.Group(); /** 혼자 움직이는 부분(성냥개비, 바늘, 종의 꼭지) */ readonly part: THREE.Object3D | null = null; readonly mats: THREE.ShaderMaterial[] = []; private tones: { u: U; v: THREE.Vector3 }[] = []; readonly sand: U | null = null; readonly glass: U | null = null;
  slot = 0; home = new THREE.Vector3(); yaw = 0; /** 골라서 들린 정도 */ up = 0; want = 0; /** 떨어져 놓이는 시간 */ fall = 1; private bump = 0; private bv = 0; private rx = 0; private rz = 0; private vx = 0; private vz = 0; acting = false; glow = 0; fill = 0; press = 0;
  constructor(readonly models: ThingModels, readonly kind: number, id: number, readonly side: 1 | -1) {
    for (const [geo, p, name] of models.kinds[kind].parts) { const m = thingMaterial(p, id), mesh = new THREE.Mesh(geo, m); mesh.name = name; this.mats.push(m); mesh.layers.enable(1); mesh.frustumCulled = false; if (m.uniforms.uTone) this.tones.push({ u: m.uniforms, v: (m.uniforms.uTone.value as THREE.Vector3).clone() }); if (p === 'sand') this.sand = m.uniforms; if (p === 'mirror') this.glass = m.uniforms;
      if (name === 'stick' || name === 'needle' || name === 'knob') { this.part = mesh; if (name === 'stick') { mesh.position.copy(STICK_REST.p); mesh.rotation.y = STICK_REST.yaw; } } this.g.add(mesh); }
  }
  get model() { return this.models.kinds[this.kind]; }
  place(p: V3T, yaw: number, slot: number) { this.home.copy(p); this.yaw = yaw; this.slot = slot; if (!this.acting) { this.g.position.copy(p); this.g.rotation.set(0, yaw, 0, 'YXZ'); } }
  /** 놓여 있을 때 잡히는 자리와 자세 */
  spot(): Spot { const e: Turn = [0, 0, this.yaw, 0, 0], q = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw), base = this.home.clone().setY(this.home.y + this.lift());
    if (this.kind === MATCH) { e[2] += STICK_REST.yaw; return { p: STICK_GRIP.clone().applyAxisAngle(Y, STICK_REST.yaw).add(STICK_REST.p).applyQuaternion(q).add(base), e }; }
    return { p: (this.kind === NEEDLE ? NEEDLE_GRIP : this.model.grip).clone().applyQuaternion(q).add(base), e }; }
  /** 동작 중의 자세 */
  pose(s: Spot) {
    const q = turnQ(s.e); if (this.kind === MATCH || this.kind === NEEDLE) { const m = this.part!, inv = this.g.quaternion.clone().invert(), grip = this.kind === MATCH ? STICK_GRIP : NEEDLE_GRIP; m.position.copy(s.p.clone().sub(grip.clone().applyQuaternion(q)).sub(this.g.position).applyQuaternion(inv)); m.quaternion.copy(inv.multiply(q)); return; }
    this.g.quaternion.copy(q); this.g.position.copy(s.p).sub(this.model.grip.clone().applyQuaternion(q)); }
  /** 움직이는 부분의 한 점(성냥 머리, 바늘귀)의 자리 */
  tip(p: V3T) { this.g.updateMatrixWorld(true); return (this.part ?? this.g).localToWorld(p.clone()); }
  private lift() { return this.want || this.up > 0.001 ? 0.030 * this.up : 0; }
  nudge(k: number) { this.bv += k; this.vx += (Math.random() - 0.5) * k * 40; this.vz += (Math.random() - 0.5) * k * 40; }
  update(dt: number, time: number, tick: (k: number) => void) {
    this.up += (this.want - this.up) * (1 - Math.exp(-dt * 13)); if (!this.want && this.up < 1e-4) this.up = 0; const l = Math.max(this.up, this.glow); for (const t of this.tones) (t.u.uTone.value as THREE.Vector3).copy(t.v).addScaledVector(new THREE.Vector3(0.35, 0.8, 0.7), l * (0.85 + 0.15 * Math.sin(time * 4.2)));
    if (this.sand) { this.sand.uFill.value = this.fill; this.sand.uFlow.value = this.fill > 0.001 && this.fill < 0.999 ? 1 : 0; this.g.updateMatrixWorld(); (this.sand.uMid.value as THREE.Vector3).set(0, this.model.grip.y, 0).applyMatrix4(this.g.matrixWorld); }
    if (this.kind === BELL && this.part) { this.press *= Math.exp(-dt * 11); if (this.press < 1e-4) this.press = 0; this.part.position.y = -0.0045 * this.press; }
    if (this.acting) return;
    for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 1 / 240) { const h = Math.min(left, 1 / 240); this.bv -= 7 * h; this.bump += this.bv * h; if (this.bump < 0) { this.bump = 0; if (this.bv < -0.16) { tick(Math.min(0.6, -this.bv)); this.bv *= -0.30; } else this.bv = 0; } this.vx += (-this.rx * 700 - this.vx * 14) * h; this.vz += (-this.rz * 700 - this.vz * 14) * h; this.rx += this.vx * h; this.rz += this.vz * h; }
    if (Math.abs(this.rx) + Math.abs(this.rz) < 1e-4 && Math.abs(this.vx) + Math.abs(this.vz) < 4e-3) this.rx = this.rz = this.vx = this.vz = 0; // 눈에 안 보이는 떨림은 멈춘다
    this.g.position.copy(this.home); this.g.position.y += this.bump + this.lift() + 0.0022 * this.up * Math.sin(time * 2.4); this.g.rotation.set(this.rx + this.up * 0.10 * Math.sin(time * 1.7), this.yaw + this.up * 0.22 * Math.sin(time * 1.1), this.rz + this.up * 0.06 * Math.sin(time * 2.1 + 1), 'YXZ');
  }
  /** 위에서 떨어져 놓인다 */
  drop() { this.bump = 0.13; this.bv = 0; this.rx = 0.25; this.rz = -0.18; }
  dispose() { for (const m of this.mats) m.dispose(); }
}
/** 놓이는 방향. 긴 물건은 좁은 자리에 맞춰 눕힌다 */
export const lay = (m: ThingModels['kinds'][0], side: 1 | -1, wide: boolean) => (m.w <= 0.05 ? m.yaw : side < 0 ? -1.42 : wide ? 1.10 + m.yaw * 0.35 : 1.05 + m.yaw * 0.35);
/** 자리들. 세로 화면에선 보드 앞줄, 가로 화면에선 오른쪽 */
export function places(wide: boolean) {
  const mine: [number, number][] = wide ? [[0.318, 0.150], [0.400, 0.050], [0.322, -0.055], [0.402, -0.150], [0.322, -0.205]] : [[-0.030, 0.374], [0.055, 0.394], [0.135, 0.368], [0.210, 0.400], [0.020, 0.470]];
  return { mine, his: [[-0.312, -0.318], [-0.306, -0.222], [-0.304, -0.118], [-0.300, -0.018], [-0.390, -0.20]] as [number, number][], bell: (wide ? [-0.338, 0.105] : [-0.212, 0.392]) as [number, number] };
}
/** 기물이 얼어붙은 발치의 서리 */
export const frostMat = () => thingMaterial('ice', 104);
/** 부서진 칸 아래의 돌무더기 */
export const pitMat = () => solidMaterial({ id: 105, edge: 2, tone: [0, 0.35, 1.3], kind: 'PIECE' });
/** 부서진 칸에서 뻗어 나가는 금 */
export function crackLines(p: V3T, seed: number) {
  const P: number[] = [], r = (n: number) => { const x = Math.sin(seed * 31.7 + n * 91.3) * 43758.5; return x - Math.floor(x); }, w = 0.0009;
  const seg = (x: number, z: number, X: number, Z: number, a: number, b: number) => { const l = Math.hypot(X - x, Z - z) || 1, nx = -(Z - z) / l, nz = (X - x) / l; P.push(x - nx * a, 0, z - nz * a, X - nx * b, 0, Z - nz * b, x + nx * a, 0, z + nz * a, x + nx * a, 0, z + nz * a, X - nx * b, 0, Z - nz * b, X + nx * b, 0, Z + nz * b); };
  for (let i = 0; i < 9; i++) { let a = (i / 9) * 6.283 + r(i) * 0.5, x = Math.sin(a) * SQ * 0.40, z = Math.cos(a) * SQ * 0.40; const n = 3 + ((r(i + 20) * 4) | 0); for (let k = 0; k < n; k++) { a += (r(i * 7 + k) - 0.5) * 1.3; const d = 0.007 + 0.011 * r(i * 11 + k), X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (Math.max(Math.abs(p.x + X), Math.abs(p.z + Z)) > SQ * 4) break; seg(x, z, X, Z, w * (1 - k / n) + 0.0003, w * (1 - (k + 1) / n) + 0.0002); if (k === 1 && r(i + 40) > 0.4) { const b = a + 0.9; seg(X, Z, X + Math.sin(b) * d, Z + Math.cos(b) * d, w * 0.6, 0.0002); } x = X; z = Z; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: GOUT + 'void main(){ emit(.2,.4,12.,0.,vec3(0.,1.,0.)); }' })); m.position.copy(p).setY(BOARD_TOP + 0.0018); m.frustumCulled = false; return m;
}
/** 불빛이 보여 주는 왕의 다음 수: 빛으로만 된 기물이 갈 길을 거듭 걷는다 */
export class Ghost {
  readonly m: THREE.Mesh; private t = 0; k = 0; want = 1; private u: U; private light: THREE.Mesh;
  constructor(geo: THREE.BufferGeometry, private a: V3T, private b: V3T, private hop: number, yaw: number) {
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, uK: { value: 0 } }, vertexShader: 'out vec3 vP,vN,vL; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vL=position; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: GOUT + 'in vec3 vP,vN,vL; uniform float uK; void main(){ vec3 e=normalize(cameraPosition-vP),n=normalize(vN); float f=1.-abs(dot(n,e)); float s=texture(tNoise,vec2(vL.x*4.+vL.z*3.,vL.y*6.-uTime*.35)).g; if(f*.75+s*.55<1.18-.62*uK) discard; emit(5.,.5,33.,1.,n); }' });
    this.u = mat.uniforms; this.m = new THREE.Mesh(geo, mat); this.m.rotation.y = yaw; this.m.frustumCulled = false; this.light = new THREE.Mesh(); this.m.add(this.light); this.m.position.copy(a); }
  update(dt: number) { this.t += dt; this.k += (this.want - this.k) * (1 - Math.exp(-dt * (this.want ? 6 : 9))); const c = this.t % 2.6, e = smooth((c - 0.15) / 0.85); this.m.position.lerpVectors(this.a, this.b, e); this.m.position.y += Math.sin(clamp01(e) * Math.PI) * this.hop; this.u.uK.value = this.k * (c > 2.2 ? 1 - smooth((c - 2.2) / 0.3) : c < 0.15 ? c / 0.15 : 1); return this.want || this.k > 0.02; }
}
/** 까마귀: 멀리서 날아와 물건을 물고 주인에게 떨어뜨린 뒤 떠난다 */
export class Crow {
  readonly g = new THREE.Group(); private body = new THREE.Group(); private wings: [THREE.Object3D, THREE.Object3D, number][] = []; t = -1; private path!: THREE.CatmullRomCurve3; private tg = 0; private td = 0; dur = 0; cargo: Thing | null = null; private flap = 0; private last = 0; private cb: { flap: () => void; grab: () => void; drop: () => void } | null = null; private to = new THREE.Vector3(); private did = 0;
  constructor(models: ThingModels) { const mat = solidMaterial({ id: 106, edge: 2, tone: [0.1, 0.55, 1.5], kind: 'PIECE', spec: 0.9 }); const M = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.layers.enable(1); m.frustumCulled = false; return m; }; mat.side = THREE.DoubleSide; this.body.add(M(models.crow.body));
    for (const s of [1, -1]) { const a = new THREE.Group(), i = new THREE.Group(), o = new THREE.Group(); a.position.set(s * 0.011, 0.013, -0.024); a.scale.x = s; i.add(M(models.crow.wi)); o.add(M(models.crow.wo)); o.position.set(0.063, 0.001, 0); i.add(o); a.add(i); this.body.add(a); this.wings.push([i, o, s]); } this.g.add(this.body); this.g.visible = false; }
  get busy() { return this.t >= 0; }
  /** 날던 것을 거두고 물고 있던 물건을 내준다 */ stop() { const c = this.cargo; this.t = -1; this.cargo = null; this.g.visible = false; return c; }
  /** 왕의 하늘 쪽 또는 내 머리 위에서 나타난다 */
  fly(cargo: Thing, to: V3T, side: 1 | -1, cb: { flap: () => void; grab: () => void; drop: () => void }) { const a = cargo.g.position.clone(), h = 0.075, A = a.clone().setY(a.y + h), B = to.clone().setY(h + 0.02), s = side > 0 ? -1 : 1, far = new THREE.Vector3(side > 0 ? -1.5 : 1.3, 1.15, side > 0 ? -2.6 : -2.2); this.to.copy(to); this.cargo = cargo; this.cb = cb;
    const pts = [far, far.clone().lerp(A, 0.55).add(new THREE.Vector3(0.12, 0.16, 0.1)), A.clone().add(new THREE.Vector3(-0.10 * s, 0.085, -0.13)), A, A.clone().lerp(B, 0.45).add(new THREE.Vector3(0.02, 0.135, 0)), B, B.clone().add(new THREE.Vector3(0.30, 0.22, side > 0 ? 0.10 : -0.15)), new THREE.Vector3(side > 0 ? 1.1 : 1.6, 1.0, side > 0 ? 0.7 : -1.6)];
    this.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); this.tg = 3 / 7; this.td = 5 / 7; this.dur = 2.05; this.t = 0; this.did = 0; this.flap = 0; this.g.visible = true; }
  private pos(t: number) { const x = clamp01(t / this.dur), K = [[0, 0], [0.30, 2 / 7], [0.42, this.tg], [0.71, this.td], [1, 1]]; let i = 0; while (i < 3 && x > K[i + 1][0]) i++; const [x0, u0] = K[i], [x1, u1] = K[i + 1], q = (x - x0) / (x1 - x0); return this.path.getPoint(u0 + (u1 - u0) * q); }
  update(dt: number) {
    if (this.t < 0) return false; this.t += dt; const x = this.t / this.dur, p = this.pos(this.t), a = this.pos(this.t - 0.03), b = this.pos(this.t + 0.03), v = b.clone().sub(a), yaw = Math.atan2(-v.x, -v.z), pit = Math.atan2(v.y, Math.hypot(v.x, v.z)); this.g.position.copy(p);
    const slow = Math.exp(-(((x - 0.42) / 0.07) ** 2)) + Math.exp(-(((x - 0.71) / 0.06) ** 2)), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp01(slow) * 0.55 + pit * 0.65 * (1 - slow * 0.5), yaw, Math.sin(this.t * 3) * 0.12, 'YXZ')); if (this.t < dt * 1.5) this.g.quaternion.copy(q); else this.g.quaternion.slerp(q, 1 - Math.exp(-dt * 13));
    const rate = 17 + 15 * slow, was = Math.floor(this.flap / 6.283); this.flap += rate * dt; if (Math.floor(this.flap / 6.283) !== was) this.cb!.flap(); const w = Math.sin(this.flap), l = Math.sin(this.flap - 0.9), amp = x < 0.16 ? 0.35 : 0.85; for (const [i, o] of this.wings) { i.rotation.z = 0.16 + w * 0.62 * amp; o.rotation.z = -0.12 + l * 0.72 * amp; i.rotation.y = 0.10 * Math.cos(this.flap); } this.body.position.y = -w * 0.006;
    if (this.did < 1 && x >= 0.42) { this.did = 1; this.cargo!.acting = true; this.cb!.grab(); }
    if (this.did === 1 && this.cargo) { const beak = new THREE.Vector3(0, -0.004, -0.088).applyQuaternion(this.g.quaternion).add(this.g.position), c = this.cargo; this.last += dt; c.g.position.copy(beak).sub(new THREE.Vector3(0, c.model.h * 0.82, 0)); c.g.rotation.set(0.35 * Math.sin(this.t * 9), c.yaw, 0.3 * Math.sin(this.t * 7.3)); }
    if (this.did === 1 && x >= 0.71) { this.did = 2; const c = this.cargo!; c.acting = false; this.cargo = null; this.cb!.drop(); }
    if (x >= 1) { this.t = -1; this.g.visible = false; return true; } return false; }
}
/** 바늘을 따라가는 실. 화면에서 늘 1픽셀이다 */
export class Thread { readonly line: THREE.Line; private P = new Float32Array(90 * 3); private n = 0; constructor() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); this.line = new THREE.Line(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...shared }, vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: GOUT + 'void main(){ emit(5.,0.,20.,0.,vec3(0.)); }' })); this.line.frustumCulled = false; this.line.visible = false; }
  /** 실패에서 풀려 나와, 꿰맨 자리들을 돌아, 바늘귀까지 */
  set(a: V3T, loops: V3T[], b: V3T, slack: number) { const pts = [a, a.clone().lerp(loops[0] ?? b, 0.5).setY(Math.min(a.y, b.y) * 0.4 + 0.004 + slack * 0.02), ...loops, b], c = new THREE.CatmullRomCurve3(pts); this.n = 90; for (let i = 0; i < 90; i++) { const p = c.getPoint(i / 89); this.P.set([p.x, p.y, p.z], i * 3); } this.line.geometry.setDrawRange(0, this.n); this.line.geometry.attributes.position.needsUpdate = true; this.line.visible = true; } }
