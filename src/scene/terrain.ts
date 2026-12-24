import * as THREE from 'three';
import { fbm, ridged, vnoise } from '../render/noise';
import { GOUT, NEARER, shared } from '../render/shared';
const D = Math.PI / 180;
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const GROUND = -0.74;
const at = (r: number, az: number) => [r * Math.sin(az * D), -r * Math.cos(az * D)] as const;
const PEAK = at(1000, -8.2), SHOULDER = at(950, -18.5), RIGHT = at(400, 35), LEFT = at(760, -40), BACK = at(1220, 27);

function cone(x: number, z: number, c: readonly [number, number], R: number, seed: number) {
  const dx = x - c[0], dz = z - c[1], rho = Math.hypot(dx, dz); if (rho >= R * 1.281) return { rho, s: 0 }; const a = Math.atan2(dx, dz); // 아래 lobes 는 1.28 을 넘지 않는다
  const lobes = 0.72 + 0.56 * vnoise(Math.cos(a) * 1.6 + 9, Math.sin(a) * 1.6 + 9, seed);
  return { rho, s: Math.max(0, 1 - rho / (R * lobes)) };
}
/** 지형 높이(m)와 바위 정도. 카메라는 원점 근처, 정면은 -z */
export function terrain(x: number, z: number): { y: number; rock: number } {
  const r = Math.hypot(x, z);
  // 탁자가 놓인 턱: 몇 미터 앞에서 골짜기로 떨어진다
  const lip = 3.6 + 1.8 * vnoise(x * 0.5 + 2, z * 0.5, 3);
  let y = GROUND + (vnoise(x * 0.9, z * 0.9, 4) - 0.5) * 0.10 * ss(1, 4, r) + 0.10 * ss(2, lip, r) - 46 * ss(lip * 0.8, 105, r) - 1.2 * ss(lip, lip + 5, r);
  const v = ss(80, 330, r);
  if (v > 0) y += v * (fbm(x / 210, z / 210, 4, 21) - 0.5) * (56 - 34 * ss(500, 950, r)) + v * (ridged(x / 90, z / 90, 3, 33) - 0.5) * 9;
  let rock = -1;
  const p = cone(x, z, PEAK, 360, 51);
  const h = cone(x, z, SHOULDER, 205, 61), b = cone(x, z, BACK, 330, 62), on = p.s > 0 || h.s > 0 || b.s > 0;
  if (on) { const crag = (ridged(x / 85, z / 85, 5, 71) - 0.55) * 62;
  const pk = 268 * (0.80 * Math.pow(p.s, 1.02) + 0.20 * Math.exp(-p.rho / 42)) + crag * ss(0, 0.3, p.s) * ss(4, 90, p.rho);
  const sh = 118 * Math.pow(h.s, 0.85) + crag * 0.55 * ss(0, 0.4, h.s) * ss(3, 60, h.rho);
  const bk = 46 * Math.pow(b.s, 0.9) + crag * 0.4 * ss(0, 0.4, b.s);
  const mt = Math.max(pk, sh, bk);
  y += mt * ss(0, 25, mt); rock = Math.max(rock, (y - 6 - 30 * (fbm(x / 70, z / 70, 3, 5) - 0.5)) / 26); }
  const rt = cone(x, z, RIGHT, 190, 81); y += 50 * Math.pow(rt.s, 0.8); rock = Math.max(rock, rt.s * 5 - 1.1);
  const lf = cone(x, z, LEFT, 260, 82); y += 44 * Math.pow(lf.s, 0.9); rock = Math.max(rock, lf.s * 4 - 1.3);
  // 먼 끝은 바다 밑으로 가라앉는다
  y -= ss(1010, 1300, r) * 60 * (1 - Math.min(1, b.s * 3)) * (1 - Math.min(1, p.s * 4));
  return { y, rock };
}

export function makeTerrain() {
  const rs: number[] = [];
  const seg = (a: number, b: number, n: number, pow = 1) => { for (let i = 0; i < n; i++) rs.push(a * Math.pow(b / a, Math.pow(i / n, pow))); };
  seg(0.9, 9, 26); seg(9, 110, 14); seg(110, 300, 40); seg(300, 760, 40); seg(760, 1120, 62); seg(1120, 1800, 16); rs.push(1800);
  const as: number[] = [];
  for (let a = -74; a <= 74.01; a += Math.abs(a) < 27 ? 0.22 : 0.62) as.push(a);
  const W = as.length, H = rs.length, pos = new Float32Array(W * H * 3), nor = new Float32Array(W * H * 3), rock = new Float32Array(W * H);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    const [x, z] = at(rs[j], as[k]), t = terrain(x, z), e = Math.max(0.05, rs[j] * 0.004);
    pos.set([x, t.y, z], i * 3); rock[i] = t.rock;
    const nx = t.y - terrain(x + e, z).y, nz = t.y - terrain(x, z + e).y, l = Math.hypot(nx, e, nz);
    nor.set([nx / l, e / l, nz / l], i * 3);
  }
  const pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3), ra = new THREE.BufferAttribute(rock, 1), group = new THREE.Group(), parts: { mesh: THREE.Mesh; hull: THREE.Vector3[] }[] = [];
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...shared }, side: THREE.DoubleSide,
    vertexShader: NEARER + 'in float rock; out vec3 vP,vN; out float vR; void main(){ vP=position; vN=normal; vR=rock; gl_Position=projectionMatrix*viewMatrix*vec4(nearer(position),1.); }',
    fragmentShader: GOUT + /* glsl */ `
      in vec3 vP,vN; in float vR; uniform float uAva;
      void main(){
        vec3 n=normalize(vN); float r=length(vP.xz); float far=smoothstep(14.,70.,r);
        // 먼 곳은 시선각 좌표로 무늬를 만들어 레퍼런스처럼 옆으로 누운 얼룩이 되게 한다
        vec3 d=normalize(vP-vec3(0.,.5,0.)); vec2 s=vec2(atan(d.x,-d.z),asin(d.y));
        vec2 u=mix(vP.xz*.05,s*vec2(1.6,4.4),far);
        float n1=texture(tNoise,u).r, n2=texture(tNoise,u*2.7+.4).g, n3=texture(tNoise,u*6.+.2).b;
        float rk=vR*1.25+(n1-.5)*1.5+(n2-.5)*1.1+(n3-.5)*.4;
        // 눈밭에 드러난 길쭉한 바위 얼룩
        vec2 pu=vec2(s.x*2.1+s.y*2.3,s.y*8.5-s.x*.7);
        float patch_=texture(tNoise,pu+.63).r*.75+texture(tNoise,pu*3.1).g*.25;
        rk=max(rk,mix(-1.,(patch_-.755)*14.,far));
        float v;
        if(rk>.0){
          float sp=texture(tNoise,s*vec2(5.,8.)).g;
          v=1.02+.20*smoothstep(.45,.75,sp)+.10*max(dot(n,normalize(vec3(.8,.4,.1))),0.);
          v+= .9*smoothstep(.80,.93,texture(tNoise,s*vec2(9.,5.)+.5).a)*smoothstep(1.6,.2,rk)*far;
        } else {
          float low=texture(tNoise,s*vec2(.62,1.25)+.21).r;
          float lit=mix(dot(n,normalize(vec3(.72,.62,-.12)))+(n1-.5)*.5, .32+.42*dot(n,normalize(vec3(.72,.62,-.12)))+(low-.5)*.85+(n2-.5)*.13+.20*smoothstep(.10,.34,abs(s.x+.02)), far);
          v=lit>mix(.67,.64,far)?5.:4.;
          // 등고선을 따라 도는 성긴 점
          float ct=texture(tNoise,mix(vP.xz*.32,vec2(s.x*3.2,s.y*21.),far)).a;
          v-=.32*smoothstep(.72,.95,ct)+.07*smoothstep(.62,.8,n3);
          v-=smoothstep(-.12,-.01,rk)*.4;
          // 탁자 밑 그늘
          vec2 q=max(abs(vP.xz-vec2(0.,.06))-vec2(.45,.4),0.); v-=2.6*exp(-dot(q,q)*3.5)*(1.-far);
        }
        float gr=1.;
        if(uAva>0.){ // 눈사태: 능선에서 시작해 부글거리며 쏟아진다
          float nn=texture(tNoise,vec2(s.x*2.2,s.y*1.4+uTime*.10)).r, n4=texture(tNoise,vec2(s.x*7.+uTime*.05,s.y*6.+uTime*.45)).g, n5=texture(tNoise,vec2(s.x*15.,s.y*15.+uTime*.8)).b;
          float front=.40-uAva*.62+(nn-.5)*.16+.05*sin(s.x*9.+nn*6.), k=smoothstep(front-.006,front+.012,s.y)*(1.-smoothstep(front+.10,front+.34,s.y))*smoothstep(0.,.05,uAva)*smoothstep(1.,.86,uAva)*far;
          v=mix(v,2.2+3.4*smoothstep(.30,.68,n4*.6+n5*.4)-1.3*exp(-pow((s.y-front-.012)/.012,2.)),k); gr=mix(1.,1.3,k); }
        emit(v,gr,2.,2.,n);
      }`,
  });
  // 부채꼴 조각으로 나눠 화면 밖은 그리지 않는다. 정점은 함께 쓰므로 이음새가 없다
  const NA = 14, bands = [0, 40, H - 1];
  for (let b = 0; b < 2; b++) for (let s = 0; s < NA; s++) {
    const j0 = bands[b], j1 = bands[b + 1], k0 = Math.round((s * (W - 1)) / NA), k1 = Math.round(((s + 1) * (W - 1)) / NA), idx = new Uint32Array((k1 - k0) * (j1 - j0) * 6); let o = 0, lo = 1e9, hi = -1e9;
    for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) { const a = j * W + k; idx.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], o); o += 6; }
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const y = pos[(j * W + k) * 3 + 1]; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('rock', ra); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 50; group.add(mesh);
    const far = rs[j1] / Math.cos(((as[k1] - as[k0]) / 2) * D), hull: THREE.Vector3[] = []; for (const a of [as[k0], as[k1]]) for (const r of [rs[j0], far]) for (const y of [lo, hi]) { const [x, z] = at(r, a); hull.push(new THREE.Vector3(x, y, z)); } // 바깥 호가 불룩한 만큼 넉넉하게 감싼 덩어리
    parts.push({ mesh, hull });
  }
  const F = new THREE.Frustum(), M = new THREE.Matrix4();
  const cull = (cam: THREE.Camera) => { F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const p of parts) p.mesh.visible = !F.planes.some((q) => p.hull.every((v) => q.distanceToPoint(v) < 0)); };
  return { group, cull };
}
