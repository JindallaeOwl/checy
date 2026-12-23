import * as THREE from 'three';
import { blobs } from '../model/store';
import { GOUT, ID, shared } from '../render/shared';
import { solidMaterial } from '../render/solid';
import { BASE, chestXf, FACE, NECK, solveJoints, type Pose } from './body';
import { bandTexture, chestTexture } from './embroidery';
import { FIRE, makeSolids } from './solids';
import { LiveCloth, meshNormals, type KingData, tuck } from './runtime';
import { Arm, KINGARM } from '../hand/hand';
import { chain, FINGERS, type V } from '../hand/rig';
import { idleAct, type Act } from './act';
import { makeGem } from './gem';
import ClothWorker from './cloth.worker?worker&inline';

const I16 = (n: string) => new Int16Array(blobs.get(n)!.buffer as ArrayBuffer), U16 = (n: string) => new Uint16Array(blobs.get(n)!.buffer as ArrayBuffer);
/** 천과 단단한 천 장식이 함께 쓰는 명암: 왕 전용 주광 + 차폐 + 달의 테두리 빛 + 화로 */
export const CLOTH_LIGHT = /* glsl */ `
uniform vec3 uKeyK,uMoon,uFireP; uniform float uFireI; uniform sampler2D uShadowK; uniform mat4 uShadowMK;
float shadowK(vec3 p,vec3 n){ vec4 s=uShadowMK*vec4(p+n*.006,1.); vec3 c=s.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.; float r=0.; for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*2.2/1024.; r+=step(c.z-.0016,texture(uShadowK,c.xy+o).r);} return r/9.; }
float clothTone(vec3 p,vec3 n,vec3 g,vec3 T,vec3 e,float ao,float sheen){
  float d=dot(n,uKeyK), sh=shadowK(p,g)*smoothstep(-.05,.2,dot(g,uKeyK));
  float lit=smoothstep(-.12,.82,d)*mix(.30,1.,sh);
  float fill=.5+.5*dot(n,normalize(vec3(.70,.05,.70)));
  float a=smoothstep(.08,.80,ao);
  float s=lit*.62*mix(.62,1.,a)+a*(.16+.26*fill*fill);
  vec3 h=normalize(uKeyK+e); float th=dot(normalize(T),h); float sp=pow(max(1.-th*th,0.),28.)*max(dot(n,h),0.);  // 결을 가로지르는 비단 광택
  float v=mix(1.35,4.32,smoothstep(.13,.90,s))+sheen*sp*(.25+.75*sh)*a;
  v+=1.1*pow(1.-max(dot(n,e),0.),3.)*max(dot(n,normalize(uMoon+vec3(0.,.5,0.))),0.)*a;
  vec3 f=uFireP-p; float r2=dot(f,f); v+=uFireI*.85*max(dot(n,f*inversesqrt(r2)),0.)/(1.+r2*3.)*a*(1.-smoothstep(4.2,4.9,v));
  return v; }`;

/** 탁자의 왕 쪽 끝. 팔 그림자가 여기까지 오지 않으면 탁자 그림자를 다시 그리지 않는다 */ const TABLE_BACK = -0.507;
export class King {
  /** 매 24분의 1초마다 무엇을 할지 묻는다 */ act: (t: number, dt: number) => Act = idleAct; calm = 0; readonly arms: [Arm, Arm]; private pending: Act | null = null; private local: LiveCloth | null = null; private lastPose: Pose = BASE; private spare = new ArrayBuffer(0); private data: KingData;
  readonly group = new THREE.Group(); private head = new THREE.Group(); private chest = new THREE.Group();
  private geo = new THREE.BufferGeometry(); private w: Worker | null = null; private n: number; private busy = true; private last = 0; private clock = 0; private beatT = 0;
  private gem = makeGem(); private gemK = 0; private uAura = { value: 0 }; /** 눈빛의 세기 */ get aura() { return this.uAura.value; } get gemPos() { return this.gem.position; } get gemGlow() { return this.gem.visible ? this.gemK : 0; }
  private fire: THREE.Mesh; private fireI = { value: 1 }; readonly firePos = new THREE.Vector3(FIRE[0], FIRE[1], FIRE[2]);
  constructor() {
    const S = makeSolids(), d: KingData = { pos: I16('pos'), uv: I16('uv'), panel: blobs.get('panel')!, tri: U16('tri'), warp: U16('warp') }, n = (this.n = d.pos.length / 3); this.data = d;
    const lights = { ...shared, uFireP: { value: this.firePos }, uFireI: this.fireI };
    // ---- 옷
    const P = tuck(Float32Array.from(d.pos, (q) => q / 25000), d.uv, d.panel), N = new Float32Array(n * 3), W = new Float32Array(n * 3); meshNormals(P, N, d.tri);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) W[i * 3 + k] = P[d.warp[i * 2 + 1] * 3 + k] - P[d.warp[i * 2] * 3 + k];
    const dyn = (a: Float32Array) => { const b = new THREE.BufferAttribute(a, 3); b.setUsage(THREE.DynamicDrawUsage); return b; };
    const g = this.geo; g.setAttribute('position', dyn(P)); g.setAttribute('normal', dyn(N)); g.setAttribute('warp', dyn(W));
    g.setAttribute('puv', new THREE.BufferAttribute(Float32Array.from(d.uv, (q) => q / 30000), 2)); g.setAttribute('ao', new THREE.BufferAttribute(blobs.get('ao')!, 1, true)); g.setAttribute('panel', new THREE.BufferAttribute(Float32Array.from(d.panel), 1)); g.setIndex(new THREE.BufferAttribute(d.tri, 1));
    const cloth = new THREE.Mesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...lights, tBand: { value: bandTexture() }, tChest: { value: chestTexture() } },
      vertexShader: `in vec3 warp; in vec2 puv; in float ao,panel; out vec3 vP,vN,vT; out vec2 vU; out float vA; flat out int vG; out float vF;
        void main(){ vP=position; vN=normal; vT=warp; vU=puv; vA=ao; int k=int(panel+.5); vG=k/4; vF=float(k%4)-1.; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v;
          // 어깨를 덮은 두건 자락은 늘 겉옷 위에 있다. 팔을 내밀어 천이 겹쳐도 소매가 뚫고 나와 보이지 않게 깊이만 살짝 앞으로 둔다
          if(vG==2){ float b=.05*smoothstep(.34,.44,abs(puv.x)); vec4 q=projectionMatrix*vec4(v.xyz*(1.-b/length(v.xyz)),1.); gl_Position.z=q.z/q.w*gl_Position.w; } }`,
      fragmentShader: GOUT + CLOTH_LIGHT + /* glsl */ `
        in vec3 vP,vN,vT; in vec2 vU; in float vA; flat in int vG; in float vF; uniform sampler2D tBand,tChest;
        float edgeU(float v){ float t=clamp(v/.17,0.,1.); return .082+.068*t*t*(3.-2.*t)+.018*max(0.,v-.17); }
        void main(){
          vec3 e=normalize(cameraPosition-vP), n=normalize(vN); if(dot(n,e)<0.) n=-n; vec3 g=n, T=normalize(vT), B=normalize(cross(n,T));
          vec2 u=vU; float a=vA, sheen=.75, pl;
          // 잔주름: 세로실을 따라 길게 흐르는 가는 골. 세기는 주름이 몰리는 자리에서만 커진다
          vec2 w=vG==1?vec2(u.x*3.4,u.y*.34):vG==2?vec2(u.y*2.6,abs(u.x)*.45):vec2(u.y*2.4+u.x*.5,u.x*.55);
          float e1=.010, k0=texture(tNoise,w).g, k1=texture(tNoise,w+vec2(e1,0.)).g;
          float amt=vG==1?.55:vG==2?.14:.30; if(vG==1&&abs(u.x)<.262) amt=1.05; if(vG==0&&u.y>.23) amt=.10;
          vec3 D=vG==1?B:vG==2?B:T; float sl=(k1-k0)*7.*amt; n=normalize(n-D*sl);
          float v=clothTone(vP,n,g,T,e,a,vG==2?.45:sheen), gr=.75; if(vG==1){ v=min(1.4+(v-1.35)*1.08,5.); v=max(v,mix(0.,3.7,smoothstep(.34,.12,abs(dot(g,e)))*smoothstep(-.35,.10,dot(g,uKeyK)))); } // 접힌 모서리에 검은 점이 끼지 않게
          v-=max(sl,0.)*.55;
          if(vG==1){ // 앞섶 자수 띠
            float s=abs(u.x)-edgeU(u.y); if(abs(u.x)<.262&&vF>-.5&&s<.036){
              float b=(s-.004)/.030; float lit=clamp((v-1.6)/3.,0.,1.);
              if(b>0.&&b<1.){ vec4 t=texture(tBand,vec2(u.x<0.?b:1.-b,u.y/.060)); v=mix(1.35+1.0*lit,2.7+2.3*lit*(.5+.8*t.g),smoothstep(.35,.65,t.r)); gr=.5; }
              else v=min(v+.45,5.); 
            }
            float c=.90-abs(u.x); if(c<.030&&c>.006){ vec4 t=texture(tBand,vec2(c/.030,u.y/.060)); v=mix(v-1.6,v+.3,t.r); }
          } else if(vG==0){
            if(u.y>.150&&u.y<.285){ float X=u.x/.16, wb=(texture(tNoise,vec2(u.x*1.3,.37)).g-.5)*.020; // 허리띠에 눌려 겹친 주름의 골
              for(int k=0;k<4;k++){ float f=float(k), y0=.170+f*.025, sk=(k%2==0?1.:-1.)*(.05+.02*f); float q=u.y-y0-.019*(1.-X*X)-sk*u.x+wb*(1.+f*.4), len=smoothstep(.0,.05,.145-abs(u.x-(k%2==0?-.03:.035)*f*.6)); v+=len*(1.-.18*f)*(-1.25*exp(-q*q/(.0028*.0028))*step(q,.0) -1.25*exp(-q/.0060)*step(0.,q)*.75+.55*exp(-pow((q+.008)/.0050,2.))); } }
            // 가슴 자수
            vec2 q=vec2((u.x+.075)/.150,(u.y-.236)/.310); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 t=texture(tChest,q); float lit=clamp((v-1.6)/3.,0.,1.);
              v=mix(v,1.15+1.25*lit+2.2*lit*smoothstep(.72,1.,t.g),smoothstep(.3,.7,t.r)); gr=mix(gr,.5,t.r); }
          } else { v=mix(1.3,v-.38,smoothstep(1.2,2.6,v)); v=mix(v,3.05,.3*step(v,3.05)*smoothstep(.17,.26,abs(u.x))); // 어깨 위의 짧은 주름은 때처럼 보이지 않게 옅게. 두건: 얇아서 겹친 곳이 비치고, 가장자리에 가는 자수
            float s=min(u.y,.68-abs(u.x));
            if(s<.006) v=min(v+.5,5.); else if(s<.020) v-=.85*smoothstep(.35,.6,texture(tBand,vec2((s-.006)/.014,(u.y<.68-abs(u.x)?u.x:u.y)/.030)).r);
            if(s<.02&&abs(u.x)<.17) v=max(v,3.7);
          }
          emit(clamp(v,1.2,5.),gr,30.,1.,n);
        }` }));
    cloth.frustumCulled = false; cloth.layers.enable(2); this.group.add(cloth);
    // ---- 단단한 것들
    const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; if (cast) q.layers.enable(2); to.add(q); return q; };
    const soft = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: lights,
      vertexShader: 'in float ao; out vec3 vP,vN,vL; out float vA; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vA=ao; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: GOUT + CLOTH_LIGHT + 'in vec3 vP,vN,vL; in float vA; void main(){ vec3 e=normalize(cameraPosition-vP),n=normalize(vN); float v=clothTone(vP,n,n,vec3(1.,0.,0.),e,vA*.85+.05,.3)-.30; float y=vL.y+.0009*sin(vL.x*70.); float fz=smoothstep(-.81,-.77,vL.z); if(y>.745){ for(int k=0;k<3;k++){ float q=(y-(k==0?.7535:k==1?.7692:.7830))/.0019; v-=1.9*exp(-q*q)*fz; } if(y>.784){ float m=texture(tNoise,vec2(vL.x*1.5,(y+vL.x*vL.x*3.)*11.)).a; v-=1.15*smoothstep(.62,.92,m); } } emit(clamp(v,1.1,5.),.75,30.,1.,n); }' });
    add(this.head, S.cap, soft); add(this.head, S.wimple, soft);
    const face = new THREE.DataTexture(blobs.get('face')!, 256, 320, THREE.RedFormat); face.magFilter = THREE.LinearFilter; face.minFilter = THREE.LinearMipmapLinearFilter; face.generateMipmaps = true; face.needsUpdate = true;
    add(this.head, S.mask, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...lights, tFace: { value: face }, uAura: this.uAura },
      vertexShader: `out vec3 vP,vN; out vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vU=vec2((position.x+.092)/.184,(position.y-${FACE[1]}+.112)/.210); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: GOUT + CLOTH_LIGHT + `in vec3 vP,vN; in vec2 vU; uniform sampler2D tFace; uniform float uAura; void main(){ vec3 e=normalize(cameraPosition-vP),n=normalize(vN); float v=texture(tFace,vU).r*5.1;
        float sh=shadowK(vP,n); v*=mix(.72,1.,sh); vec3 r=reflect(-e,n); v+=1.2*pow(max(dot(r,normalize(uFireP-vP)),0.),10.)*uFireI; // 고개와 불꽃에 따라 흐르는 반사
        if(uAura>.01){ vec2 q=vec2(abs(vU.x*.184-.092),vU.y*.210-.112); float x=(q.x-.0345)/.0185, y=q.y-.0137-.0044*x*x+.0016*x; float f=.90+.10*sin(uTime*3.1)*sin(uTime*1.7); // 눈꺼풀 밑의 틈에서 새어 나오는 빛
          float slit=(1.-smoothstep(.55,1.0,abs(x)))*exp(-pow(y/(.0019*(1.-.70*x*x)+.0003),2.)), fall=exp(-length(vec2((q.x-.0345)*.62,y))/.0085)*(y>0.?.75:1.); v=max(v,uAura*f*(6.2*slit+1.7*fall)); }
        emit(clamp(v,.25,5.),.55,30.,1.,n); }` }));
    add(this.chest, S.belts, solidMaterial({ id: ID.king, edge: 0, tone: [0.7, 1.9, 3.7], kind: 'METAL', spec: 1.5, king: true, grain: 0.6 }));
    add(this.group, S.chair, solidMaterial({ id: ID.chair, edge: 2, tone: [0.55, 1.0, 1.75], kind: 'LEATHER', spec: 0.35, king: true }));
    add(this.group, S.studs, solidMaterial({ id: ID.chair, edge: 1, tone: [0.6, 1.9, 3.8], kind: 'METAL', spec: 1.3, king: true, grain: 0.7 }));
    add(this.group, S.brazier, solidMaterial({ id: ID.iron, edge: 1, tone: [0.5, 1.0, 1.8], kind: 'METAL', spec: 0.8, king: true }), false);
    add(this.group, S.coal, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...shared }, vertexShader: 'out vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: GOUT + 'in vec3 vP; void main(){ float h=texture(tNoise,vP.xz*5.+vP.y*3.).b*.6+.4*texture(tNoise,vP.xz*3.+uTime*.02).g; emit(mix(.8,4.6,smoothstep(.42,.66,h)),1.,22.,0.,vec3(0.)); }' }), false);
    // ---- 화로 불꽃: 여러 갈래가 꼬이며 끊어진다
    const fg = new THREE.PlaneGeometry(0.36, 0.42); fg.translate(0, 0.175, 0);
    this.fire = new THREE.Mesh(fg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared },
      vertexShader: 'out vec2 vU; void main(){ vU=uv; vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz, r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); gl_Position=projectionMatrix*viewMatrix*vec4(c+r*position.x+vec3(0.,position.y,0.),1.); }',
      fragmentShader: GOUT + `in vec2 vU; void main(){ float t=vU.y, x=(vU.x-.5)*2.; float tm=uTime;
        x+=(texture(tNoise,vec2(.31,t*.35-tm*.42)).r-.5)*1.1*t+(texture(tNoise,vec2(x*.12+.6,t*.8-tm*.85)).g-.5)*.75*sqrt(t);
        float n=texture(tNoise,vec2(x*.34+.2,t*.42-tm*.62)).g*.65+texture(tNoise,vec2(x*.7,t*.9-tm*1.15)).b*.35;
        float env=(1.-smoothstep(.10,.78,abs(x)/(1.02-.62*t)))*smoothstep(0.,.05,t)*1.08; float f=env-(t*.72)+(n-.5)*1.55; if(f<.30) discard;
        emit(2.6+3.*smoothstep(.30,.72,f),1.,22.,0.,vec3(0.)); }` }));
    this.fire.position.copy(this.firePos).y -= 0.115; this.group.add(this.fire); this.group.add(this.head, this.chest); this.head.matrixAutoUpdate = this.chest.matrixAutoUpdate = false; const glove = () => solidMaterial({ id: ID.king, edge: 2, tone: [1.9, 3.2, 4.9], kind: 'CLOTH', spec: 0.25, king: true, grain: 0.85, hand: true });
    this.arms = [new Arm(KINGARM, glove()), new Arm(KINGARM, glove(), true)]; for (const a of this.arms) { a.mesh.layers.enable(1); a.mesh.layers.enable(2); this.group.add(a.mesh); } this.group.add(this.gem); this.show(idleAct(0));
    try { this.w = new ClothWorker(); this.w.onmessage = (ev) => this.receive(ev.data); this.w.onerror = (er) => { console.warn('천 워커를 못 켜서 여기서 푼다', er.message); this.fallback(); }; this.w.postMessage({ init: d }); } catch (er) { console.warn(er); this.fallback(); }
  }
  private fallback() { this.w = null; this.local = new LiveCloth(this.data); this.spare = new ArrayBuffer(this.n * 36); this.busy = false; if (this.pending) this.show(this.pending); }
  /** 지난번보다 1mm 도 안 움직였다. 이럴 때는 그림자가 한 장면 늦어도 보이지 않는다 */ slow = false; private was = new Float32Array(108);
  private show(a: Act) { this.applyPose(a.pose); const j = solveJoints(a.pose); for (const s of [0, 1] as const) { const A = this.arms[s]; A.set(j.sh[s] as V, j.el[s] as V, j.wr[s] as V, a.q[s], a.fingers[s]); if (A.moved(this.was, s * 54) > 0.001) this.slow = false; if (A.farthest(shared.uKey.value) > TABLE_BACK - 0.08) A.mesh.layers.enable(1); else A.mesh.layers.disable(1); } this.press(a, j.wr); this.magic(a); a.shown?.(); this.pending = null; }
  /** 손이 탁자에 닿은 만큼 그 밑에 그늘을 깐다 */
  private press(a: Act, wr: [V, V]) {
    let on = 0; const p = new THREE.Vector3(), q = new THREE.Vector3(), at = (v: V, s: number, o: THREE.Vector3) => o.set(s ? -v[0] : v[0], v[1], v[2]).applyQuaternion(a.q[s]).add(p0.set(...wr[s])), p0 = new THREE.Vector3();
    for (const s of [0, 1]) for (let f = 0; f < 6; f++) { const c = f ? chain(f - 1, a.fingers[s][f - 1]).p : null, r = f ? FINGERS[f - 1].r[2] * 0.7 : 0.024; at(c ? c[f > 1 ? 1 : 2] : [0.004, -0.015, 0.022], s, p); at(c ? c[3] : [0, -0.011, 0.078], s, q);
      const gap = Math.max(0, Math.min(p.y, q.y) - (f ? FINGERS[f - 1].r[3] : 0.002)), k = p.z > -0.53 && q.y > -0.02 ? Math.exp(-((gap / 0.014) ** 2)) : 0, i = s * 6 + f; shared.uPress.value[i].set(p.x, p.z, q.x, q.z); shared.uPressK.value[i].set(k, r); on = Math.max(on, k); }
    shared.uPressOn.value = on;
  }
  private magic(a: Act) {
    this.uAura.value = a.aura ?? 0;
    const g = a.gem; this.gem.visible = !!g; this.gemK = g ? g.k : 0; if (g) this.gem.position.set(...g.p);
  }
  private applyPose(p: Pose) {
    const j = solveJoints(p), m = j.headM, o = chestXf(NECK, p.lean, p.breath, p.twist), t = [0, 1, 2].map((r) => o[r] - (m[r * 3] * NECK[0] + m[r * 3 + 1] * NECK[1] + m[r * 3 + 2] * NECK[2]));
    this.head.matrix.set(m[0], m[1], m[2], t[0], m[3], m[4], m[5], t[1], m[6], m[7], m[8], t[2], 0, 0, 0, 1);
    const C: V[] = [[0, 0.09, -0.73], [1, 0.09, -0.73], [0, 1.09, -0.73], [0, 0.09, 0.27]].map((q) => chestXf(q as V, p.lean, 0)), O = C[0]; this.chest.matrix.set(C[1][0] - O[0], C[2][0] - O[0], C[3][0] - O[0], 0, C[1][1] - O[1], C[2][1] - O[1], C[3][1] - O[1], 0, C[1][2] - O[2], C[2][2] - O[2], C[3][2] - O[2], 0, 0, 0, 0, 1).multiply(new THREE.Matrix4().makeTranslation(0, -0.09, 0.73)); this.chest.matrix.setPosition(new THREE.Vector3(0, -0.09, 0.73).applyMatrix4(new THREE.Matrix4().extractRotation(this.chest.matrix)).add(new THREE.Vector3(O[0], O[1] + p.breath * 0.002, O[2]))); this.group.updateMatrixWorld(true);
  }
  private receive(m: { ready?: boolean; b?: ArrayBuffer }) {
    this.busy = false; if (!m.b) return; const n = this.n, g = this.geo; { const q = new Float32Array(m.b, 0, n * 3), o = g.attributes.position.array; let d = 0; for (let i = 0; i < n * 3; i += 7) d = Math.max(d, Math.abs(q[i] - o[i])); this.slow = d < 0.001; }
    ([['position', 0], ['normal', 12], ['warp', 24]] as const).forEach(([k, o]) => { const a = g.attributes[k] as THREE.BufferAttribute; (a.array as Float32Array).set(new Float32Array(m.b!, n * o, n * 3)); a.needsUpdate = true; });
    if (this.pending) this.show(this.pending); this.w?.postMessage({ back: m.b }, [m.b]);
  }
  /** 왕은 초당 24번만 새로 그린다. 불꽃과 카메라는 매 프레임 */
  update(time: number, dt: number, storm: number) {
    this.clock += dt; const f = 0.86 + 0.10 * Math.sin(time * 8.3) + 0.07 * Math.sin(time * 14.9 + 1); this.fireI.value = f;
    if (this.gem.visible) { const k = this.gemK, y = this.gem.position.y; this.gem.rotation.set(0.12 * Math.sin(time * 0.9), time * 0.9, 0.10 * Math.sin(time * 0.7)); this.gem.scale.setScalar(Math.max(0.001, k * (1 + 0.25 * Math.sin(k * Math.PI)))); this.gem.position.y = y; }
    const gap = this.clock - this.last; if (!this.busy && gap >= 1 / 24 - 1e-6) {
      const d = Math.min(3, Math.floor(gap * 24 + 1e-4)) / 24; this.last = gap > 0.2 ? this.clock : this.last + d; this.beatT += d; const a = (this.pending = this.act(this.beatT, d)), m = { tick: this.beatT, // 남은 자투리는 다음으로 넘긴다. 두 번 세면 동작이 빨라진다
        wind: storm, calm: this.calm, pose: a.pose };
      if (this.w) { this.busy = true; this.w.postMessage(m); } else if (this.local) { this.local.tick(this.lastPose, a.pose, m.tick, storm, this.calm, this.spare); this.receive({ b: this.spare }); } this.lastPose = a.pose; }
    return f;
  }
}
