// 모델만 크게 보는 개발용 화면
import * as THREE from 'three';
import { GRIP, makePieces } from '../src/scene/pieces';
import { Arm, KINGARM } from '../src/hand/hand';
import { GRASP, solveGrip, TILT } from '../src/hand/rig';
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, 1800 / 1100, 0.05, 10);
r.setSize(1800, 1100, false); s.background = new THREE.Color(0x30343f); const l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(-1, 1.3, 1.2); s.add(l, new THREE.AmbientLight(0xffffff, 0.35)); c.position.set(0, 0.22, 1.45); c.lookAt(0, 0.095, 0);
const M = () => new THREE.MeshLambertMaterial({ color: 0xc8ccd8, side: THREE.DoubleSide }), P = makePieces();
for (let t = 1; t <= 6; t++) { const m = new THREE.Mesh(P.whole[t], M()); m.position.set((t - 3.5) * 0.068 - 0.12, 0, 0.1); m.rotation.y = t === 2 ? 1.1 : 0.3; s.add(m);
  P.shards[t].forEach((q) => { const w = new THREE.Mesh(q.geo, M()); w.position.copy(q.c).multiplyScalar(1.5).add(new THREE.Vector3((t - 3.5) * 0.05 + 0.27, 0, 0.1)); s.add(w); }); }
const hold = (t: number, x: number, y: number, yaw: number, spec = KINGARM, open = 0) => { const a = new Arm(spec, M()), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT, yaw, 0, 'YXZ')), g = new THREE.Vector3(...GRASP).applyQuaternion(q), at = new THREE.Vector3(x, y, 0), w = at.clone().add(new THREE.Vector3(0, GRIP[t].y, 0)).sub(g), e = w.clone().add(new THREE.Vector3(0, 0.5, -0.87).multiplyScalar(spec.fore).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)), h = e.clone().add(new THREE.Vector3(0, 0, -spec.up).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  a.set(h.toArray(), e.toArray(), w.toArray(), q, solveGrip(GRIP[t].r, open)); s.add(a.mesh); const m = new THREE.Mesh(P.whole[t], M()); m.position.copy(at); s.add(m); };
hold(1, -0.33, 0.16, 0.5); hold(4, -0.14, 0.16, -0.9); hold(6, 0.08, 0.14, 2.6); hold(5, 0.27, 0.15, 0.3, KINGARM, 0.02);
r.render(s, c); (window as any).__ok = true;
