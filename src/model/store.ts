import * as THREE from 'three';
import { bake, type BakeOpts, type SDF } from './sdf';
/** 빌드 때 구워 둔 메시 창고. 이름이 없으면(또는 압축 해제를 못 하는 브라우저면) 그 자리에서 굽는다. */
const baked = new Map<string, THREE.BufferGeometry>();
export const recorder: { on: Map<string, THREE.BufferGeometry> | null } = { on: null };
export function model(name: string, f: SDF, o: BakeOpts): THREE.BufferGeometry {
  const g = baked.get(name) ?? bake(f, o); recorder.on?.set(name, g); return g;
}
/** 메시가 아닌 구운 자료(천 상태, 얼굴 명암 등) */
export const blobs = new Map<string, Uint8Array>();
export function encodeBlobs(m: Map<string, Uint8Array>) { const h = new TextEncoder().encode(JSON.stringify([...m].map(([n, b]) => [n, b.length]))), t = new Uint8Array(4 + h.length + [...m.values()].reduce((a, b) => a + b.length, 0)); new DataView(t.buffer).setUint32(0, h.length, true); t.set(h, 4); let p = 4 + h.length; for (const b of m.values()) { t.set(b, p); p += b.length; } return t; }
export async function loadBlobs(b64: string) { const t = await inflate(b64), hl = new DataView(t.buffer).getUint32(0, true); let p = 4 + hl; for (const [n, l] of JSON.parse(new TextDecoder().decode(t.subarray(4, p)))) { blobs.set(n, t.slice(p, p + l)); p += l; } }
const zig = (v: number) => ((v << 1) ^ (v >> 31)) >>> 0, zag = (v: number) => (v >>> 1) ^ -(v & 1);
const N = 10; // 정점당: 위치 int16×3, 노멀 int8×3, ao uint8
export function encode(all: Map<string, THREE.BufferGeometry>): Uint8Array {
  const head: { n: string; v: number; i: number; s: number[]; o: number[] }[] = [], body: Uint8Array[] = [];
  for (const [n, g] of all) {
    const P = g.attributes.position.array, M = g.attributes.normal.array, A = g.attributes.ao.array, c = g.attributes.position.count;
    g.computeBoundingBox(); const b = g.boundingBox!, o = b.min.toArray(), s = b.max.toArray().map((q, i) => Math.max((q - o[i]) / 65535, 5e-5)); // 0.05mm 보다 촘촘한 정밀도는 버린다
    const seen = new Map<string, number>(), verts: number[][] = [], idx: number[] = [];
    for (let i = 0; i < c; i++) {
      const w = [0, 1, 2].map((k) => Math.round((P[i * 3 + k] - o[k]) / s[k])).concat([0, 1, 2].map((k) => Math.round(M[i * 3 + k] * 24) * 5), Math.round(A[i] * 255)), key = w.join();
      let q = seen.get(key); if (q === undefined) { q = verts.length; seen.set(key, q); verts.push(w); } idx.push(q);
    }
    // 압축이 잘 되도록 성분별로 늘어놓고, 위치와 인덱스는 차분으로 저장
    const u = new Uint8Array(verts.length * (N + 3) + idx.length * 3), d = new DataView(u.buffer); let p = 0;
    for (let k = 0; k < 3; k++) { let l = 0; const n = verts.length; verts.forEach((v, i) => { const z = zig(v[k] - l); u[p + i] = z & 255; u[p + n + i] = z >> 8 & 255; u[p + 2 * n + i] = z >> 16; l = v[k]; }); p += 3 * n; }
    for (let k = 3; k < 7; k++) for (const v of verts) d.setUint8(p++, v[k] & 255);
    let l = 0; const ni = idx.length; idx.forEach((q, i) => { const z = zig(q - l); u[p + i] = z & 255; u[p + ni + i] = z >> 8 & 255; u[p + 2 * ni + i] = z >> 16; l = q; }); p += 3 * ni;
    body.push(u.subarray(0, p)); head.push({ n, v: verts.length, i: idx.length, s, o });
  }
  const h = new TextEncoder().encode(JSON.stringify(head)), t = new Uint8Array(4 + h.length + body.reduce((a, b) => a + b.length, 0));
  new DataView(t.buffer).setUint32(0, h.length, true); t.set(h, 4); let p = 4 + h.length; for (const b of body) { t.set(b, p); p += b.length; } return t;
}
export function decode(t: Uint8Array) {
  const D = new DataView(t.buffer, t.byteOffset), hl = D.getUint32(0, true); let p = 4 + hl;
  for (const m of JSON.parse(new TextDecoder().decode(t.subarray(4, p)))) {
    const P = new Float32Array(m.v * 3), M = new Float32Array(m.v * 3), A = new Float32Array(m.v), I = new Uint32Array(m.i);
    for (let k = 0; k < 3; k++) { let l = 0; for (let i = 0; i < m.v; i++, p++) { l += zag(t[p] | (t[p + m.v] << 8) | (t[p + 2 * m.v] << 16)); P[i * 3 + k] = m.o[k] + l * m.s[k]; } p += 2 * m.v; }
    for (let k = 0; k < 3; k++) for (let i = 0; i < m.v; i++) M[i * 3 + k] = D.getInt8(p++) / 120;
    for (let i = 0; i < m.v; i++) A[i] = D.getUint8(p++) / 255;
    let l = 0; for (let i = 0; i < m.i; i++, p++) { l += zag(t[p] | (t[p + m.i] << 8) | (t[p + 2 * m.i] << 16)); I[i] = l; } p += 2 * m.i;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setAttribute('ao', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
    baked.set(m.n, g);
  }
  return baked.size;
}
export async function loadModels(b64: string) {
  return b64 ? decode(await inflate(b64)) : 0;
}
async function inflate(b64: string) {
  const raw = atob(b64), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
