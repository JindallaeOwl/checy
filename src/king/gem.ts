import * as THREE from 'three';
import { GOUT, shared } from '../render/shared';
/** 손 위에 뜨는 얼음 결정: 모서리마다 다르게 깎인 육각 결정 하나와 둘레를 도는 조각들 */
export function makeGem() {
  const P: number[] = [], rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
  const shard = (o: THREE.Vector3, ax: THREE.Vector3, r: number, up: number, dn: number, seed: number) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax.clone().normalize()), n = 6, ring = (y: number, k: number, s: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + (rnd(seed + i) - 0.5) * 0.5, R = r * k * (0.78 + 0.44 * rnd(seed + i * 3.1)); return new THREE.Vector3(Math.cos(a) * R, y + (rnd(seed + i + s) - 0.5) * r * 0.9, Math.sin(a) * R); }), A = ring(up * 0.42, 0.86, 7), B = ring(-dn * 0.30, 1, 13), T = new THREE.Vector3(r * 0.18 * (rnd(seed) - 0.5), up, r * 0.2 * (rnd(seed + 1) - 0.5)), D = new THREE.Vector3(r * 0.2 * (rnd(seed + 2) - 0.5), -dn, 0); const tri = (...v: THREE.Vector3[]) => v.forEach((x) => P.push(...x.clone().applyQuaternion(q).add(o).toArray()));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(T, A[j], A[i]); tri(A[i], A[j], B[i]); tri(A[j], B[j], B[i]); tri(D, B[i], B[j]); } };
  shard(new THREE.Vector3(), new THREE.Vector3(0.10, 1, 0.05), 0.0215, 0.066, 0.052, 1); shard(new THREE.Vector3(0.013, -0.012, 0.006), new THREE.Vector3(0.62, 0.8, 0.2), 0.0115, 0.036, 0.018, 5); shard(new THREE.Vector3(-0.012, -0.015, 0.002), new THREE.Vector3(-0.75, 0.62, 0.3), 0.0104, 0.030, 0.016, 9);
  for (let i = 0; i < 5; i++) { const a = i * 2.4; shard(new THREE.Vector3(Math.cos(a) * (0.034 + 0.008 * rnd(i)), (rnd(i + 4) - 0.5) * 0.05, Math.sin(a) * (0.034 + 0.008 * rnd(i))), new THREE.Vector3(rnd(i) - 0.5, 1, rnd(i + 9) - 0.5), 0.0032 + 0.002 * rnd(i + 2), 0.009, 0.007, 20 + i * 7); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: 'out vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: GOUT + `in vec3 vP,vN; void main(){ vec3 e=normalize(cameraPosition-vP), n=normalize(vN); if(dot(n,e)<0.) n=-n; float l=dot(n,normalize(vec3(-.5,.75,.45))), k=pow(1.-max(dot(n,e),0.),2.); float v=.7+4.0*smoothstep(-.25,.75,l)+1.1*k+1.6*pow(max(dot(reflect(-e,n),normalize(vec3(.35,.5,-.8))),0.),6.); emit(v,.5,33.,3.,n); }` }));
  m.frustumCulled = false; m.visible = false; m.layers.enable(1); return m;
}
