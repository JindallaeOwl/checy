/** 실제로 화면에 그려지는 손의 꼭짓점을 계산한다 */
import * as THREE from 'three'; import { MODELS } from '../src/generated/models'; import { loadModels } from '../src/model/store'; import { Arm, KINGARM } from '../src/hand/hand'; import { solveJoints } from '../src/king/body'; import type { Act } from '../src/king/act'; import type { HandPose, V } from '../src/hand/rig';
export interface Skin { b: number; p: THREE.Vector3; l: V }
let arms: Arm[] | null = null;
export async function hands() { await loadModels(MODELS); arms ??= [0, 1].map((s) => new Arm(KINGARM, Object.assign(new THREE.MeshBasicMaterial(), { uniforms: {} }), !!s)); return arms; }
/** 뼈 번호(2 손바닥, 3+3f+k 손가락 마디)와 월드 좌표 */
export function verts(a: Arm) {
  const g = a.mesh.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, B = (a.mesh.skeleton as THREE.Skeleton).bones.map((b, i) => b.matrixWorld.clone().multiply(a.mesh.skeleton.boneInverses[i])), v = new THREE.Vector3(), q = new THREE.Vector3(), out: Skin[] = [];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const l = v.toArray() as V, p = new THREE.Vector3(); for (let k = 0; k < 4; k++) p.addScaledVector(q.copy(v).applyMatrix4(B[I.getComponent(i, k)]), W.getComponent(i, k)); out.push({ b: I.getX(i), p, l }); }
  return out;
}
export const pose = (a: Arm, q: THREE.Quaternion, f: HandPose, w: V = [0, 0, 0]) => { const z = new THREE.Vector3(0, 0, -1).applyQuaternion(q); a.set([w[0] + z.x * 0.68, w[1] + z.y * 0.68, w[2] + z.z * 0.68], [w[0] + z.x * 0.325, w[1] + z.y * 0.325, w[2] + z.z * 0.325], w, q, f); return verts(a); };
export const act = (A: Arm[], a: Act) => { const j = solveJoints(a.pose); return ([0, 1] as const).map((s) => { A[s].set(j.sh[s] as V, j.el[s] as V, j.wr[s] as V, a.q[s], a.fingers[s]); return verts(A[s]); }); };
