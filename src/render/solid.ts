import * as THREE from 'three';
import { FINGERS } from '../hand/rig';
import { GOUT, shared } from './shared';
/** 보드 한 칸의 크기 */ const SQ = 0.058;

export interface SolidOpts {
  id: number; edge?: number; /** 그늘 / 중간 / 밝은 면의 톤 (0..5) */ tone: [number, number, number];
  grain?: number; spec?: number; /** 홈과 목처럼 우묵한 곳을 얼마나 더 어둡게 새길지(기물) */ carve?: number; kind: 'WOOD' | 'STONE' | 'WAX' | 'METAL' | 'SNOW' | 'LEATHER' | 'PIECE' | 'CLOTH'; /** 왕 쪽 조명을 받는다 */ king?: boolean; /** 손: 자세에 따라 손등 힘줄이 비친다 */ hand?: boolean;
}
/** 탁자 위 물체용 재질: 톤 3단 램프 + 달빛 그림자 + 촛불 + 구워 둔 AO */
export function solidMaterial(o: SolidOpts) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines: { [o.kind]: 1, ...(o.hand ? { HAND: 1 } : {}), ...(o.king ? { uKey: 'uKeyK', uShadow: 'uShadowK', uShadowM: 'uShadowMK' } : {}) },
    uniforms: {
      ...shared, uTone: { value: new THREE.Vector3(...o.tone) }, uId: { value: o.id }, uEdge: { value: o.edge ?? 1 },
      uGrain: { value: o.grain ?? 1 }, uSpec: { value: o.spec ?? 0 }, uCarve: { value: o.carve ?? 0 }, uFrost: { value: 0 }, uMark: { value: 0 }, ...(o.hand ? { uTendon: { value: new THREE.Vector4() } } : {}),
    },
    vertexShader: /* glsl */ `
      in float ao; 
      #ifdef USE_INSTANCING
      in vec2 iTone;
      #endif
      #include <skinning_pars_vertex>
      out vec3 vP,vN,vL; out float vAO; out vec2 vI;
      #ifdef HAND
      out vec3 vX; out float vUp;
      #endif
      void main(){
        mat4 m=modelMatrix; vI=vec2(0.);
        #ifdef USE_INSTANCING
        m=modelMatrix*instanceMatrix; vI=iTone;
        #endif
        #ifdef USE_SKINNING
        m=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);
        #endif
        vec4 w=m*vec4(position,1.); vP=w.xyz; vL=position; vN=normalize(mat3(m)*normal); vAO=ao;
        #ifdef HAND
        vX=mat3(m)*vec3(1.,0.,0.); vUp=normal.y; // 손등을 가로지르는 방향
        #endif
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: GOUT + /* glsl */ `
      in vec3 vP,vN,vL; in float vAO; in vec2 vI;
      #ifdef HAND
      in vec3 vX; in float vUp; uniform vec4 uTendon;
      const vec2 KN[4]=vec2[4](${FINGERS.slice(1).map((f) => `vec2(${f.base[0].toFixed(4)},${f.base[2].toFixed(4)})`).join(',')});
      // 장갑 밑의 힘줄: 손목 가운데에서 부채꼴로 퍼져 뼈마디로 스며든다. 손등을 가로지르는 기울기를 돌려준다
      float tendon(vec3 l){
        float s=0.; for(int k=0;k<4;k++){ float t=l.z/KN[k].y; if(t<.1||t>1.05) continue;
          float c=mix(.0015+KN[k].x*.16,KN[k].x,t)+.0010*(k<2?1.:-1.)*sin(3.1416*t), w=mix(.0021,.0036,t), d=(l.x-c)/w;
          s-=uTendon[k]*smoothstep(.12,.62,t)*(1.-smoothstep(.84,1.04,t))*d*exp(-d*d); }
        return s*(.72+.56*texture(tNoise,l.xz*vec2(3.,7.)+.2).r)*smoothstep(.25,.75,vUp); }
      #endif
      uniform vec3 uTone,uKey; uniform float uId,uEdge,uGrain,uSpec,uFrost,uCarve,uMark; uniform sampler2D uShadow,tSq; uniform mat4 uShadowM;
      uniform vec3 uCandleP[3]; uniform float uCandleI[3];
      #ifdef WOOD
      uniform vec4 uPress[12]; uniform vec2 uPressK[12]; uniform float uPressOn;
      #endif
      float shadow(vec3 p,vec3 n){
        vec4 s=uShadowM*vec4(p+n*.004,1.); vec3 c=s.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
        float r=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.4/1024.; r+=step(c.z-.0012,texture(uShadow,c.xy+o).r);} return r*.25;
      }
      void main(){
        float edge=uEdge;
        vec3 n=normalize(vN), e=normalize(cameraPosition-vP); vec3 tone=uTone+vI.x; float g=uGrain;
        float tex=0.;
        #ifdef WOOD
          float pl=floor(vP.z/.187+.33); vec2 q=vec2(vP.x*.55+pl*.37,vP.z*7.+vP.y*5.+pl*.13);
          float w=texture(tNoise,q*vec2(1.,.5)).g; 
          float ring=abs(fract(w*7.+texture(tNoise,vP.xz*.7+pl*.2).r*3.)-.5)*2.;
          tex=-.55*smoothstep(.72,.95,ring)+.28*smoothstep(.60,.85,texture(tNoise,q*vec2(2.2,1.7)).b);
          n=normalize(n+vec3(0.,0.,(w-.5)*.35));
        #endif
        #ifdef STONE
          vec3 l=vP*vec3(1.,1.,1.)+vec3(vI.y*3.7,0.,vI.y*1.9);
          vec2 lu=l.xz+vec2(l.y*.83,l.y*.57); float vein=texture(tNoise,lu*2.6).a, fine=texture(tNoise,vec2(l.x+l.z*.31,l.y*1.3+l.z*.95)*8.).b;
          tex=.50*smoothstep(.80,.90,vein)*vI.x*.8 + (fine-.5)*.45;
        #endif
        #ifdef PIECE
          vec2 lp=vec2(vL.x+vL.z*.7,vL.y+vL.z*.2); tex=((texture(tNoise,lp*9.).b-.5)*.35-.45*smoothstep(.82,.92,texture(tNoise,lp*5.+uId*.13).a))*(uCarve>0.?.45:1.)-uCarve*(1.-smoothstep(.35,.92,vAO));
        #endif
        #ifdef CLOTH
          tex=vL.z<-.325?(texture(tNoise,vec2(vL.x*14.,vL.z*5.)).b-.5)*.5:vL.z<-.075&&vL.z>-.275?.25:(texture(tNoise,vL.xz*11.).g-.5)*.55;
        #endif
        #ifdef HAND
          { vec3 X=normalize(vX); float sl=tendon(vL), k=dot(X,uKey); n=normalize(n-X*sl*.78); tex-=2.5*max(sl*k/(abs(k)+.22),0.); } // 밝은 장갑에서도 빛 반대쪽 골이 옅게 읽히게
        #endif
        #ifdef METAL
          tex=(texture(tNoise,vP.xz*6.+vP.y*4.).g-.5)*.8;
        #endif
        #ifdef LEATHER
          tex=(texture(tNoise,vP.xy*2.2+vP.z*.7).g-.5)*.7+.35*smoothstep(.70,.80,texture(tNoise,vP.xy*vec2(1.1,3.4)+.3).a);
        #endif
        #ifdef SNOW
          tex=-.55*smoothstep(.55,.75,texture(tNoise,vP.xz*3.5).b);
        #endif
        float sh=shadow(vP,n);
        float key=max(dot(n,uKey),0.)*sh;
        float shade=key*.92+.16*(.55+.45*n.y);
        #ifdef WAX
          shade+=.30*smoothstep(-.06,.02,vL.y-.03)*step(.01,uCandleI[int(vI.y)]);
        #endif
        float cs=0.; shade=min(shade,1.);
        for(int i=0;i<3;i++){ vec3 d=uCandleP[i]-vP; float r2=dot(d,d); vec3 l=d*inversesqrt(r2);
          float a=uCandleI[i]/(1.+r2*55.); shade+=a*max(dot(n,l)*.85+.15,0.); cs+=a*pow(max(dot(n,normalize(l+e)),0.),40.); }
        shade*=mix(.25,1.,vAO);
        float sp=(pow(max(dot(n,normalize(uKey+e)),0.),48.)*sh+cs)*uSpec;
        float v= shade<.5 ? mix(tone.x,tone.y,shade*2.) : mix(tone.y,tone.z,min((shade-.5)*2.,2.6));
        v+=tex+sp*2.6;
        #ifdef PIECE
          if(uMark!=0.){ float a=atan(vL.x,vL.z)*1.9099, y=vL.y, band=smoothstep(.0008,.0014,y)*(1.-smoothstep(.0066,.0072,y)); // 새긴 띠: 내 기물엔 어둡게 파이고 왕의 기물엔 밝게 드러난다. 홈마다 빛이 돈다
            float c=abs(fract(a)-.5), cut_=step(c,.17)*step(abs(y-.0038),.0021), run=.5+.5*sin(uTime*2.2-floor(a)*1.05); bool me=uMark>0.; v=mix(v,me?.35:4.6,band*step(.35,n.y<.8?1.:0.)*min(abs(uMark),1.)); v=mix(v,me?3.2+1.8*run:.6*(1.-run),cut_*band*min(abs(uMark),1.)); }
          if(uFrost>0.){ float c=texture(tNoise,vec2(vL.x+vL.z*.6,vL.y)*13.).a*.6+texture(tNoise,vec2(vL.x-vL.z,vL.y*1.4)*34.).b*.4; float up=1.-vL.y*7.; float k=smoothstep(0.,.10,uFrost*1.35+up*.12-.40-c*.62); v=mix(v,3.9+1.1*smoothstep(.45,.6,c)+.5*n.y,k*.93); }
        #endif
        #ifdef STONE
          if(abs(uId-12.)<.5){ vec2 q=vP.xz/${SQ.toFixed(3)}+4.; vec4 L=texelFetch(tSq,ivec2(clamp(q,0.,7.99)),0); vec2 c=abs(fract(q)-.5); float m=max(c.x,c.y), r=length(c);
            if(L.a>.5){ float j=texture(tNoise,vP.xz*9.).b*.16+texture(tNoise,vP.xz*31.).b*.07, k=m+j-.115; if(k<.415) discard; if(k<.445) v=.4; } // 부서진 칸은 가장자리만 들쭉날쭉 남는다
            float dot_=1.-smoothstep(.13,.34,r), ring=smoothstep(.27,.40,m); float k=L.r*dot_+L.g*ring+L.b*(1.-smoothstep(.30,.62,r)); float w=.86+.14*sin(uTime*4.2-r*5.);
            v=mix(v,5.,clamp(k*w,0.,1.)*.92); v-=1.5*(L.r+L.g)*(1.-clamp(k*1.6,0.,1.))*smoothstep(2.6,3.6,v); g=mix(g,1.35,clamp(k,0.,1.)); }
        #endif
        #ifdef WOOD
          if(uPressOn>.01&&vP.z<-.2){ float o=0.; for(int i=0;i<12;i++){ if(uPressK[i].x<.01) continue; vec2 a=uPress[i].xy,b=uPress[i].zw-a,p=vP.xz-a; float r=max(length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.))-uPressK[i].y,0.)/.011; o=max(o,uPressK[i].x*exp(-r*r)); } v*=1.-.82*o; } // 손이 닿은 자리의 그늘
        #endif
        emit(max(v,.0),g,uId,edge,n);
      }`,
  });
}
