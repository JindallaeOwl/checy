import * as THREE from 'three';
import { bake, type BakeOpts, type Grid, type SDF } from './sdf';
import { pack, STREAMS, unpack, type Packed } from './codec';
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
/** 여러 모델의 같은 종류 자료를 한 줄기로 모아야 압축이 잘 된다 */
export function encode(all: Map<string, THREE.BufferGeometry>): Uint8Array {
  const out: number[][] = Array.from({ length: STREAMS }, () => []), head: Packed[] = [];
  for (const [n, g] of all) {
    const grid = g.userData.grid as Grid; g.computeBoundingBox(); const b = g.boundingBox!, o = b.min.toArray(), s = b.max.toArray().map((q, i) => Math.max((q - o[i]) / 65535, 5e-5)); // 0.05mm 보다 촘촘한 정밀도는 버린다
    if (!grid.cells.length) { head.push({ n, v: 0, g: grid.n, min: grid.min, cell: grid.cell, s: [1, 1, 1], o: [0, 0, 0], c: 0, q: 0 }); continue; }
    head.push(pack(n, grid, g.attributes.normal.array, g.attributes.ao.array, o, s, out));
  }
  const h = new TextEncoder().encode(JSON.stringify({ head, len: out.map((q) => q.length) })), t = new Uint8Array(4 + h.length + out.reduce((a, b) => a + b.length, 0));
  new DataView(t.buffer).setUint32(0, h.length, true); t.set(h, 4); let p = 4 + h.length; for (const b of out) { t.set(b, p); p += b.length; } return t;
}
export function decode(t: Uint8Array) {
  let p = 4 + new DataView(t.buffer, t.byteOffset).getUint32(0, true); const { head, len } = JSON.parse(new TextDecoder().decode(t.subarray(4, p))) as { head: Packed[]; len: number[] }, S = len.map((l) => t.subarray(p, (p += l))), at = new Uint32Array(STREAMS);
  for (const m of head) {
    const { P, M, A, X } = unpack(m, S, at), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setAttribute('ao', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(X, 1));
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
