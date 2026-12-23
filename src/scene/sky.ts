import * as THREE from 'three';
import { GOUT, shared } from '../render/shared';
/** 하늘 돔: 짙은 밤, 넓은 달무리, 비스듬한 구름, 그리고 수평선 아래의 어두운 바다 */
export function makeSky() {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...shared, uPix: { value: 0.002 }, uMoonS: { value: new THREE.Vector3(0, 0, 1) } },
    vertexShader: 'out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: GOUT + /* glsl */ `
      in vec3 vD; uniform vec3 uMoon; uniform float uPix; uniform vec3 uMoonS;
      // 한 줄기 구름: 기울어진 축을 따라 길게 늘인 노이즈
      float streak(vec2 s,vec2 c,float ang,vec2 size,float seed,float bend){
        vec2 q=s-c; float ca=cos(ang),sa=sin(ang); q=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y); q.y-=bend*q.x*q.x;
        vec2 t=q/size; float env=exp(-t.y*t.y*1.8)*(1.-smoothstep(.45,1.1,abs(t.x)));
        vec2 u=vec2(q.x*.9+seed-uTime*.0012,q.y*8.+seed*1.7);
        float n=texture(tNoise,u).r*.55+texture(tNoise,u*vec2(2.7,2.3)+.31).g*.45;
        float f=texture(tNoise,u*vec2(3.1,6.)+.7).b;
        return env*smoothstep(.30,.78,n*.82+f*.18);
      }
      void main(){
        vec3 d=normalize(vD); vec2 s=vec2(atan(d.x,-d.z),asin(d.y));
        if(s.y<-.0045){ emit(s.y>-.0045-uPix*1.2?5.:1.+.10*step(.72,texture(tNoise,vec2(s.x*3.,s.y*90.)).g),1.,1.,0.,vec3(0.)); return; }
        float a=acos(clamp(dot(d,uMoon),-1.,1.));
        const float R=.0265;
        float low=texture(tNoise,s*vec2(.35,.9)+.13).r;
        float v=1.+.20*smoothstep(.5,.85,low);
        v+=.38*exp(-pow(max(s.y,0.)/.09,2.));                       // 지평선의 옅은 박명
        v+=1.42*(1.-smoothstep(R*3.2,R*9.5,a+.05*(low-.5)))+.45*exp(-a*a/.004); // 넓고 평평한 달무리
        float c=0.;
        c+=1.55*streak(s,vec2(-.20,.215),.34,vec2(.50,.034),.10,.10);
        c+=1.35*streak(s,vec2(-.30,.145),.27,vec2(.52,.026),.43,.12);
        c+= .95*streak(s,vec2(-.10,.310),.40,vec2(.42,.026),.77,.05);
        c+=1.50*streak(s,vec2(.40,.115),-.02,vec2(.42,.017),.21,.02);
        c+=1.05*streak(s,vec2(.36,.075),.03,vec2(.46,.012),.58,.03);
        c+=1.20*streak(s,vec2(-.62,.120),.10,vec2(.36,.030),.91,.0);
        c+= .80*streak(s,vec2(.62,.300),.22,vec2(.40,.030),.33,.05);
        c+= .55*streak(s,vec2(.05,.075),.04,vec2(.60,.014),.66,.0);
        v=min(v+c*1.55,3.75);
        float g=mix(1.,1.45,smoothstep(1.05,1.5,v))+.75*smoothstep(.1,.6,c); a=length(gl_FragCoord.xy-uMoonS.xy)*uMoonS.z; // 원근에 찌그러지지 않는 둥근 달
        if(a<R){ vec2 q=(gl_FragCoord.xy-uMoonS.xy)*uMoonS.z/R;
          float mare=smoothstep(.38,.72,texture(tNoise,q*.11+vec2(.37,.12)).r); v=4.62-.62*mare; g=1.; }
        emit(v,g,0.,0.,vec3(0.));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m);
  mesh.frustumCulled = false; mesh.renderOrder = 100; // 마지막에 그려 가려진 픽셀 계산을 아낀다
  return mesh;
}
