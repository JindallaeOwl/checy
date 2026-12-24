import * as THREE from 'three';
import { makeNoiseTexture } from './noise';
const deg = Math.PI / 180;
export const dirFrom = (azDeg: number, elDeg: number) =>
  new THREE.Vector3(Math.sin(azDeg * deg) * Math.cos(elDeg * deg), Math.sin(elDeg * deg), -Math.cos(azDeg * deg) * Math.cos(elDeg * deg));

/** 모든 재질이 함께 보는 유니폼 */
export const shared = {
  uTime: { value: 0 },
  tNoise: { value: makeNoiseTexture() as THREE.Texture },
  /** 하늘에 보이는 달의 방향 */
  uMoon: { value: dirFrom(9.5, 14.6) },
  /** 탁자에 닿는 달빛. 그림자가 너무 길어지지 않게 실제 달보다 높게 잡은 연출용 방향 */
  uKey: { value: dirFrom(28, 40) },
  uShadow: { value: null as THREE.Texture | null },
  uShadowM: { value: new THREE.Matrix4() },
  /** 왕을 비추는 주광. 앞 왼쪽 위에서 비스듬히 와서 주름과 겹침이 읽힌다 */
  uKeyK: { value: new THREE.Vector3(-0.56, 0.56, 0.61).normalize() },
  uShadowK: { value: null as THREE.Texture | null },
  uShadowMK: { value: new THREE.Matrix4() },
  /** 칸마다의 빛 8x8: r 갈 수 있는 칸, g 잡을 수 있는 칸, b 지금 겨눈 칸, a 부서진 칸 */
  tSq: { value: new THREE.DataTexture(new Uint8Array(256), 8, 8, THREE.RGBAFormat) },
  tBN: { value: null as THREE.Texture | null },
  /** 눈사태 진행 0..1 */ uAva: { value: 0 }, /** 산을 오른 정도 0..1. 오를수록 설산이 다가온다 */ uNear: { value: 0 },
  /** 0 내 촛불, 1 왕의 촛불, 2 성냥불 */ uCandleP: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  uCandleI: { value: [0, 0, 0] },
  /** 탁자에 닿은 왕의 손: 손마다 손바닥과 손가락 다섯의 선분(xz, xz)과 [진하기, 굵기] */ uPress: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uPressK: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) }, uPressOn: { value: 0 },
};
export const ID = { sky: 0, sea: 1, terrain: 2, table: 10, frame: 11, square: 12, wax: 13, brass: 14, iron: 15, drift: 16, flake: 20, tree: 21, flame: 22, king: 30, chair: 31, glint: 33, debris: 34, piece: 40 } as const;

/** 산을 오르면 먼 지형만 이쪽으로 당겨진다 */
export const NEARER = 'uniform float uNear; vec3 nearer(vec3 p){ p.xz*=1.-.36*uNear*smoothstep(80.,420.,length(p.xz)); return p; } ';
export const GOUT = /* glsl */ `
precision highp float; precision highp sampler2D;
layout(location=0) out vec4 gA; layout(location=1) out vec4 gB;
uniform float uTime; uniform sampler2D tNoise;
void emit(float v,float grain,float id,float edge,vec3 n){ gA=vec4(clamp(v,0.,5.)/6.,grain/3.,id/255.,edge/3.); gB=vec4(n*.5+.5,1.); }
`;
