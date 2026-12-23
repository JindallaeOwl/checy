import * as THREE from 'three';
import type { V3 } from './body';
import type { Joints } from './body';
/** 팔뚝에서 본 손: 꺾임(손목이 접힌 방향)과 비틂(엄지를 어깨 쪽으로 세운 자세가 0, 사람은 대략 ±85도) */
export interface Wrist { bend: THREE.Quaternion; twist: number }
const Z = new THREE.Vector3(0, 0, 1), v = (a: ArrayLike<number>) => new THREE.Vector3(a[0], a[1], a[2]);
/** 팔뚝의 좌표계. z 는 손목 쪽, x 는 엄지가 편한 쪽 */
export function forearm(j: Joints, s: 0 | 1) {
  const z = v(j.wr[s]).sub(v(j.el[s])).normalize(), x = v(j.sh[s]).sub(v(j.el[s])).multiplyScalar(s ? -1 : 1); x.addScaledVector(z, -x.dot(z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}
export function wrist(F: THREE.Quaternion, q: THREE.Quaternion): Wrist {
  const r = F.clone().invert().multiply(q), bend = new THREE.Quaternion().setFromUnitVectors(Z, Z.clone().applyQuaternion(r)), t = bend.clone().invert().multiply(r);
  let a = 2 * Math.atan2(t.z, t.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return { bend, twist: a };
}
export const flexOf = (w: Wrist) => 2 * Math.acos(Math.min(1, Math.abs(w.bend.w)));
/** 비틂을 각도로 이어 가므로 손이 팔뚝 반대쪽으로 돌아가는 일이 없다 */
export function blend(F: THREE.Quaternion, a: Wrist, b: Wrist, t: number) { return F.clone().multiply(a.bend.clone().slerp(b.bend, t)).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a.twist + (b.twist - a.twist) * t)); }
/** 팔꿈치 방향을 어깨와 손목을 잇는 축 둘레로 돌린다 */
export function swing(el: V3, j: Joints, s: 0 | 1, a: number): V3 { return v(el).applyAxisAngle(v(j.wr[s]).sub(v(j.sh[s])).normalize(), a).toArray() as V3; }
