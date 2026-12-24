import * as THREE from 'three';
export type PoseName = 'seat' | 'board' | 'foe' | 'close' | 'road';
interface Pose { pos: THREE.Vector3; pitch: number; yaw: number; fov: number }
const D = Math.PI / 180;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const quatOf = (p: { pitch: number; yaw: number }, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, p.yaw, roll, 'YXZ'));

/** 화면 비율에 맞춰 보드 8칸이 항상 들어오도록 눈의 위치를 푼다. half = 보드 절반 너비(틀 포함) */
export function solvePoses(aspect: number, half: number, top: number): Record<Exclude<PoseName, 'close'>, Pose> {
  const portrait = aspect < 1;
  const fov = portrait ? Math.min(70, (2 * Math.atan(Math.tan(18.5 * D) / aspect)) / D) : 54;
  const fovB = portrait ? fov : 33; // 가로 화면에서 숙인 시점은 화각을 좁히고 물러난다. 가까우면 내 팔이 눈앞을 막는다
  let ty = Math.tan((fov * D) / 2), tx = ty * aspect;
  const fits = (pos: THREE.Vector3, pitch: number, mx: number, yLo: number, yHi: number) => {
    const inv = quatOf({ pitch, yaw: 0 }).invert();
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sz]) => {
      const p = new THREE.Vector3(sx * half, top, sz * half).sub(pos).applyQuaternion(inv);
      if (p.z > -0.05) return false;
      const x = p.x / -p.z / tx, y = p.y / -p.z / ty;
      return Math.abs(x) <= mx && y >= yLo && y <= yHi;
    });
  };
  const solve = (mk: (t: number) => { pos: THREE.Vector3; pitch: number }, a: number, b: number, mx: number, yLo: number, yHi: number) => {
    for (let i = 0; i <= 200; i++) { const q = mk(a + ((b - a) * i) / 200); if (fits(q.pos, q.pitch, mx, yLo, yHi)) return q; }
    return mk(b);
  };
  const seatPitch = (portrait ? -11 : -8.5) * D;
  const seat = solve((z) => ({ pos: new THREE.Vector3(0, 0.36 + 0.13 * z, z), pitch: seatPitch }), portrait ? 0.9 : 0.86, 2.6, 0.965, -0.985, 1);
  const lp = (portrait ? -56 : -50) * D;
  ty = Math.tan((fovB * D) / 2); tx = ty * aspect;
  const lean = solve((d) => ({ pos: new THREE.Vector3(0, top - Math.sin(lp) * d, Math.cos(lp) * d + (portrait ? 0.015 : -0.035)), pitch: lp }), 0.5, 2.6, 0.95, portrait ? -0.84 : -0.975, 0.86);
  // 산길을 볼 때: 능선이 앞으로 서 있고 그 너머로 왕이 내려다본다. 세로 화면에선 아래에 군대가 설 자리를 남긴다
  ty = Math.tan((fov * D) / 2); tx = ty * aspect; const up = (portrait ? 31 : 25) * D, rp = (portrait ? -17 : -13.5) * D, road = solve((d) => ({ pos: new THREE.Vector3(portrait ? 0 : 0.10, top + 0.02 + Math.sin(up) * d, Math.cos(up) * d + 0.03), pitch: rp }), 0.6, 2.6, 0.94, portrait ? -0.70 : -0.86, 1);
  return {
    road: { ...road, yaw: 0, fov }, seat: { ...seat, yaw: 0, fov }, board: { ...lean, yaw: 0, fov: fovB },
    foe: { pos: seat.pos.clone().add(new THREE.Vector3(0, -0.03, -0.1)), pitch: seatPitch + 7 * D, yaw: 0, fov: fov * 0.9 },
  };
}

export class CameraRig {
  readonly cam = new THREE.PerspectiveCamera(54, 1, 0.08, 4000);
  poses!: Record<PoseName, Pose>; readonly shake = new THREE.Vector3(); /** 타격 순간 시야가 앞으로 쏠리는 정도 */ punch = 0;
  /** 결정적 순간의 낮은 각도. at 을 향해 왼쪽 앞에서 올려다본다 */
  closeUp(at: THREE.Vector3, dur = 0.35) { const f = this.poses.seat.fov, wide = this.cam.aspect < 1; const pos = new THREE.Vector3(at.x * 0.7 - (wide ? 0.10 : 0.13), wide ? 0.17 : 0.15, at.z + (wide ? 0.50 : 0.44)), d = at.clone().setY(0.115).sub(pos); this.poses.close = { pos, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) + 0.06, fov: f * 0.86 }; this.name = 'seat'; this.go('close', dur); }
  /** 산길의 한 자리를 가까이 들여다본다 */
  focus(at: THREE.Vector3, dur = 0.45, from = -1) { const tall = this.cam.aspect < 1, pos = at.clone().add(new THREE.Vector3(0.19 * from, tall ? 0.20 : 0.21, 0.38)), d = at.clone().add(new THREE.Vector3(0.004, 0.048, 0)).sub(pos); this.poses.close = { pos, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov: this.poses.seat.fov * 0.80 }; if (this.name === 'close') this.name = 'seat'; this.go('close', dur); }
  name: PoseName = 'seat';
  private from!: Pose; private cur!: Pose; private t = 1; private dur = 0.5;
  private look = new THREE.Vector2(); private lookV = new THREE.Vector2(); readonly lookTarget = new THREE.Vector2(); /** 고른 물건 쪽으로 돌린 시선 */ readonly nudge = new THREE.Vector2();
  sway = 1;
  constructor(private half: number, private top: number) {}
  resize(aspect: number) {
    const s = solvePoses(aspect, this.half, this.top); this.poses = { ...s, close: this.poses?.close ?? clone(s.seat) }; this.cam.aspect = aspect; if (this.t < 1 && this.cur) return; // 움직이는 중이면 새 자리로 마저 간다
    this.cur = clone(this.poses[this.name]); this.from = clone(this.cur); this.t = 1;
  }
  go(n: PoseName, dur = 0.5) { if (n === this.name) return; this.from = clone(this.cur); this.name = n; this.t = 0; this.dur = dur; }
  update(time: number, dt: number) {
    const to = this.poses[this.name];
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur); const k = easeInOut(this.t), c = this.cur, f = this.from;
      c.pos.lerpVectors(f.pos, to.pos, k); c.pos.y += Math.sin(k * Math.PI) * 0.025; // 몸을 숙일 때의 작은 호
      c.pitch = f.pitch + (to.pitch - f.pitch) * k; c.yaw = f.yaw + (to.yaw - f.yaw) * k; c.fov = f.fov + (to.fov - f.fov) * k;
    }
    // 둘러보기: 스프링으로 따라가고 손을 떼면 돌아온다
    for (const a of ['x', 'y'] as const) { this.lookV[a] += ((this.lookTarget[a] + this.nudge[a] - this.look[a]) * 70 - this.lookV[a] * 15) * dt; this.look[a] += this.lookV[a] * dt; }
    const s = this.sway * (this.name === 'board' ? 0.45 : 1), br = Math.sin(time * 1.25);
    const cam = this.cam;
    cam.position.copy(this.cur.pos); cam.position.y += s * 0.0032 * br; cam.position.x += s * 0.0026 * Math.sin(time * 0.53);
    const sh = this.shake; cam.position.x += sh.x; cam.position.y += sh.y;
    cam.quaternion.copy(quatOf({ pitch: sh.y * 0.9 + this.cur.pitch + this.look.y + s * 0.0021 * Math.sin(time * 1.25 - 0.7), yaw: this.cur.yaw + this.look.x + s * 0.0024 * Math.sin(time * 0.41) }, sh.z * 1.4 + s * 0.0016 * Math.sin(time * 0.6 + 1)));
    this.punch *= Math.exp(-dt * 7); cam.fov = this.cur.fov * (1 - 0.055 * this.punch);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
const clone = (p: Pose): Pose => ({ ...p, pos: p.pos.clone() });
