import * as THREE from 'three';
import { BN_DATA, BN_SIZE } from '../generated/bluenoise';
import { paletteRGB } from './palette';
import { shared } from './shared';
import type { Res } from './resolution';
import { ShadowMap } from './shadow';

const POST = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tA,tB,tD,tBN,tNoise;
uniform vec2 uSize; uniform vec2 uNF; uniform vec3 uPal[6];
uniform mat3 uH0,uH1; uniform vec3 uAx0,uAx1; uniform mat3 uRay;
uniform float uTime,uStorm,uInvert,uDim; uniform vec4 uGlow[5]; uniform vec2 uGlowD[5]; uniform float uWoozy;
out vec4 o;
float lin(ivec2 p){ p=clamp(p,ivec2(0),ivec2(uSize)-1); float z=texelFetch(tD,p,0).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec4 A(ivec2 p){ return texelFetch(tA,clamp(p,ivec2(0),ivec2(uSize)-1),0); }
// 디더 무늬를 화면이 아니라 시선 방향에 붙인다. 기준 자세 둘(정면, 보드) 중 가까운 평면으로 되투영.
float blue(vec2 fc,vec3 dir){
  vec3 q = dot(dir,uAx0)>dot(dir,uAx1) ? uH0*vec3(fc,1.) : uH1*vec3(fc,1.);
  vec2 t = q.z>.05 ? q.xy/q.z : fc;
  ivec2 i = ivec2(floor(t)) & ${BN_SIZE - 1};
  return (texelFetch(tBN,i,0).r*255.+.5)/256.;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy); if(uWoozy>0.){ vec2 q=gl_FragCoord.xy/uSize.y; vec2 w=vec2(sin(q.y*13.+uTime*3.1)+.6*sin(q.y*29.-uTime*2.3),.8*sin(q.x*17.+uTime*2.6)); p=clamp(ivec2(gl_FragCoord.xy+w*uWoozy*uSize.y*.016),ivec2(0),ivec2(uSize)-1); } vec4 a=A(p); // 술기운
  float v=a.r*6., grain=a.g*3.; int id=int(a.b*255.+.5), edge=int(a.a*3.+.5);
  float d=lin(p);
  vec3 dir=normalize(uRay*vec3(gl_FragCoord.xy,1.));
  v-=uDim*smoothstep(1.3,2.3,v)*(.35+.65*smoothstep(1.3,2.6,d)); // 달빛이 어두워진다
  // ---- 1px 외곽선: 항상 "가까운 쪽" 픽셀에만 그어 두께가 1을 넘지 않게 한다
  float line=0.; float farV=0.; bool man=(id>=40&&id<100)||(id>=110&&id<=113); // 기물은 작아서 머리와 목, 목과 받침의 겹침까지 옅은 선으로 나눈다
  if(edge>0){
    ivec2 N[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
    for(int k=0;k<4;k++){
      vec4 b=A(p+N[k]); float dn=lin(p+N[k]); int bi=int(b.b*255.+.5);
      if(bi==20) continue;
      float jump=(dn-d)/d;
      if(bi!=id){ if(jump>.004){ line=1.; farV=max(farV,b.r*6.);} }
      else if(edge>=2){
        float back=d-lin(p-N[k]);
        if((dn-d)-max(back,0.)*1.6 > (man?.0075:d*.06)){ line=max(line,man?.6:1.); farV=max(farV,b.r*6.); }
        else if(edge==3&&k<3&&k!=1){
          vec3 n0=texelFetch(tB,p,0).xyz*2.-1., n1=texelFetch(tB,clamp(p+N[k],ivec2(0),ivec2(uSize)-1),0).xyz*2.-1.;
          if(dot(n0,n1)<.55 && abs(jump)<.03){ line=max(line,.6); farV=max(farV,b.r*6.); }
        }
      }
    }
  }
  if(line>0.&&id==33) v=.3; // 결정은 흰 옷 앞에서도 읽히게 어두운 테
  else if(line>0.){
    if(v<2.7) { v = line>.9?5.: max(v,3.2); grain=0.; }
    else if(farV>3.4){ v = line<.9&&man?2.:1.; grain=0.; } // 밝은 기물의 안쪽 선은 바깥 윤곽보다 한 단계 옅게
  }
  // ---- 불꽃 둘레의 빛무리
  for(int k=0;k<5;k++){
    if(uGlow[k].w<=0.) continue; vec2 r=(gl_FragCoord.xy-uGlow[k].xy)/uGlow[k].z; float g=exp(-dot(r,r)*3.)+.45*exp(-length(r)*2.6);
    float behind=smoothstep(-.05,.25,d-uGlowD[k].x);
    v+=uGlow[k].w*g*(.35+.65*behind)*(1.-smoothstep(3.6,4.6,v));
  }
  // ---- 눈보라
  if(uStorm>.001){
    vec2 s=vec2(atan(dir.x,-dir.z),dir.y); s=vec2(.94*s.x+.34*s.y,-.34*s.x+.94*s.y); // 바람은 왼쪽 아래로 비스듬히 분다
    float g1=texture(tNoise,s*vec2(.34,1.9)+vec2(uTime*.23,0.)).r;
    float g2=texture(tNoise,s*vec2(.95,6.5)+vec2(uTime*.55,.3)).g;
    float sheet=smoothstep(.38,.74,g1*.55+g2*.45);
    float dist=1.-exp(-d*.0045*uStorm); 
    float k=clamp((dist*.17+sheet*sheet*(.12+.62*dist)+.03)*uStorm,0.,.9);
    v=mix(v,2.9+1.7*sheet,k); grain=mix(grain,1.7,k);
  }
  float n=blue(gl_FragCoord.xy,dir)-.5;
  // 톤이 단계값에 붙어 있을 땐 완전한 단색 면이 되도록 살짝 눌러 준다
  float f=v+n*max(grain,1.);
  if(grain<.95){ float fl=floor(v), fr=clamp((v-fl-.5)/max(grain,.05)+.5,0.,1.); f=fl+fr+n; } // 또렷해야 하는 곳은 디더 폭을 좁힌다
  else if(grain<=1.) { float fl=floor(v), fr=v-fl; fr=clamp((fr-.03)/.94,0.,1.); f=fl+fr+n; }
  int idx=int(clamp(floor(f+.5),0.,5.));
  if(uInvert>.5) idx=5-idx;
  o=vec4(uPal[idx],1.);
}`;

export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private rt!: THREE.WebGLRenderTarget;
  readonly shadows: ShadowMap[] = []; private casters: THREE.Mesh[] = [];
  /** 카메라마다 안 보이는 덩어리를 미리 끈다 */ cull: ((cam: THREE.Camera) => void) | null = null;
  private shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private post: THREE.ShaderMaterial;
  private quad: THREE.Mesh;
  private qScene = new THREE.Scene();
  private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private refs = [new THREE.Quaternion(), new THREE.Quaternion()];
  res!: Res;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 팔레트 값을 그대로 내보낸다
    this.renderer.toneMapping = THREE.NoToneMapping;
    const raw = atob(BN_DATA), bn = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bn[i] = raw.charCodeAt(i);
    const tBN = new THREE.DataTexture(bn, BN_SIZE, BN_SIZE, THREE.RedFormat);
    tBN.needsUpdate = true; shared.tBN.value = tBN;
    this.post = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POST,
      uniforms: {
        tA: { value: null }, tB: { value: null }, tD: { value: null }, tBN: { value: tBN }, tNoise: shared.tNoise,
        uSize: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uPal: { value: chunk3(paletteRGB()) },
        uH0: { value: new THREE.Matrix3() }, uH1: { value: new THREE.Matrix3() }, uRay: { value: new THREE.Matrix3() },
        uAx0: { value: new THREE.Vector3() }, uAx1: { value: new THREE.Vector3() },
        uTime: shared.uTime, uStorm: { value: 0 }, uInvert: { value: 0 }, uDim: { value: 0 }, uWoozy: { value: 0 },
        uGlow: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 0, 1, 0)) }, uGlowD: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector2()) },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false; this.qScene.add(this.quad);

    const make = (dir: THREE.Vector3, at: THREE.Vector3, half: number, layer: number, tex: { value: THREE.Texture | null }, mat: { value: THREE.Matrix4 }) => {
      const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.5, 5.5), s = new ShadowMap(cam, layer);
      cam.position.copy(dir).multiplyScalar(3).add(at); cam.lookAt(at); cam.updateMatrixWorld();
      tex.value = s.texture; mat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.shadows.push(s);
    };
    make(shared.uKey.value, new THREE.Vector3(), 1.05, 1, shared.uShadow, shared.uShadowM);
    make(shared.uKeyK.value, new THREE.Vector3(0, 0.33, -0.85), 0.66, 2, shared.uShadowK, shared.uShadowMK);
    canvas.addEventListener('webglcontextrestored', () => this.shadows.forEach((s) => s.reset()));
  }
  get uniforms() { return this.post.uniforms; }

  /** 디더 무늬의 기준 시선 두 개. 카메라 자세가 바뀔 때가 아니라 화면 크기가 바뀔 때만 정한다. */
  setDitherAnchors(a: THREE.Quaternion, b: THREE.Quaternion) { this.refs[0].copy(a); this.refs[1].copy(b); }

  resize(res: Res) {
    const o = this.res; if (this.rt && o.w === res.w && o.h === res.h && o.cssW === res.cssW && o.cssH === res.cssH) return; // 같은 크기면 다시 만들지 않는다
    this.res = res; this.rt?.dispose();
    const depth = new THREE.DepthTexture(res.w, res.h, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(res.w, res.h, { count: 2, depthTexture: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType });
    this.renderer.setPixelRatio(1); this.renderer.setSize(res.w, res.h, false);
    this.canvas.style.width = res.cssW + 'px'; this.canvas.style.height = res.cssH + 'px';
    const u = this.post.uniforms;
    u.tA.value = this.rt.textures[0]; u.tB.value = this.rt.textures[1]; u.tD.value = depth; u.uSize.value.set(res.w, res.h);
  }

  private mir: THREE.WebGLRenderTarget | null = null; private mcam = new THREE.PerspectiveCamera(30, 0.82, 0.12, 400);
  /** 거울 속 장면을 작게 그려 둔다. 결과는 외곽선 없는 명암 */
  mirror(scene: THREE.Scene, eye: THREE.Vector3, at: THREE.Vector3, fov: number) {
    const m = (this.mir ??= new THREE.WebGLRenderTarget(180, 220, { count: 2, depthTexture: new THREE.DepthTexture(180, 220, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType })), c = this.mcam, r = this.renderer;
    c.fov = fov; c.position.copy(eye); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.cull?.(c); r.setRenderTarget(m); r.clear(true, true, false); r.render(scene, c); r.setRenderTarget(null); return m.textures[0];
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.renderer, u = this.post.uniforms;
    scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; // 네 번 그리는 동안 한 번만 계산한다
    // 그림자 두 장: 탁자(달빛)와 왕(주광)
    const list = this.casters; list.length = 0; collect(scene, list);
    scene.overrideMaterial = this.shadowMat; for (const s of this.shadows) s.render(r, scene, list); scene.overrideMaterial = null;
    // G-buffer
    if (!cam.parent && cam.matrixWorldAutoUpdate) cam.updateMatrixWorld(); this.cull?.(cam); r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(scene, cam); scene.matrixWorldAutoUpdate = true;
    // 시선 고정 디더용 호모그래피
    const { w, h } = this.res, f = h / 2 / Math.tan((cam.fov * Math.PI) / 360);
    const { K, Ki, R, m4, qi } = T; Ki.set(1 / f, 0, -w / 2 / f, 0, 1 / f, -h / 2 / f, 0, 0, -1); K.set(f, 0, -w / 2, 0, f, -h / 2, 0, 0, -1);
    const ray = (u.uRay.value as THREE.Matrix3).setFromMatrix4(m4.makeRotationFromQuaternion(cam.quaternion)).multiply(Ki);
    for (let i = 0; i < 2; i++) { const q = this.refs[i];
      (u[i ? 'uH1' : 'uH0'].value as THREE.Matrix3).copy(K).multiply(R.setFromMatrix4(m4.makeRotationFromQuaternion(qi.copy(q).invert()))).multiply(ray);
      (u[i ? 'uAx1' : 'uAx0'].value as THREE.Vector3).set(0, 0, -1).applyQuaternion(q);
    }
    u.uNF.value.set(cam.near, cam.far);
    r.setRenderTarget(null); r.render(this.qScene, this.qCam);
  }
}
const chunk3 = (a: number[]) => Array.from({ length: a.length / 3 }, (_, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]));
const T = { K: new THREE.Matrix3(), Ki: new THREE.Matrix3(), R: new THREE.Matrix3(), m4: new THREE.Matrix4(), qi: new THREE.Quaternion() };
/** 그림자를 드리우는(레이어 1, 2) 보이는 메시들 */
function collect(o: THREE.Object3D, out: THREE.Mesh[]) { if (!o.visible) return; if ((o as THREE.Mesh).isMesh && o.layers.mask & 6) out.push(o as THREE.Mesh); for (const c of o.children) collect(c, out); }
