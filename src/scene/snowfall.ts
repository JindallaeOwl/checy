import * as THREE from 'three';
import { rng } from '../render/noise';
import { GOUT, shared } from '../render/shared';
/** 흩날리는 눈송이. storm 이 오르면 수가 늘고 옆으로 세차게 분다. */
export class Snowfall {
  readonly points: THREE.Points;
  private off = new THREE.Vector3();
  private u = { uOff: { value: this.off }, uAmt: { value: 0.3 }, uPx: { value: 600 } };
  constructor(count = 2400) {
    const R = rng(9), p = new Float32Array(count * 3), k = new Float32Array(count);
    for (let i = 0; i < count; i++) { p.set([R(), R(), R()], i * 3); k[i] = i / count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...shared, ...this.u },
      vertexShader: `in float k; uniform vec3 uOff; uniform float uAmt,uPx,uTime;
        void main(){ vec3 b=vec3(9.,5.,11.); vec3 q=fract(position+uOff/b*(0.75+.5*fract(k*37.)))*b+vec3(-4.5,-1.2,-10.2);
          q.xz+=.10*vec2(sin(uTime*.9+k*80.),cos(uTime*.7+k*50.));
          vec4 v=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*v; float d=-v.z;
          gl_PointSize=clamp(floor(uPx*.0085/d*(.6+.8*fract(k*91.))+.5),1.,3.);
          if(k>uAmt||d<.55) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: GOUT + 'void main(){ emit(5.,0.,20.,0.,vec3(0.)); }',
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 60;
  }
  update(dt: number, storm: number, px: number) {
    this.off.x -= dt * (0.16 + 7 * storm); this.off.y -= dt * (0.26 + 1.1 * storm); this.off.z += dt * (0.05 + 1.2 * storm);
    this.u.uAmt.value = 0.10 + 0.90 * storm; this.u.uPx.value = px;
  }
}
