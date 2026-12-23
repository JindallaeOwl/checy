import * as THREE from 'three';
/** 그림자 한 장. 가만히 있는 것은 바탕에 한 번만 그려 두고, 움직인 것만 그 위에 덧그린다. 아무것도 안 움직였으면 지난 그림자를 그대로 쓴다.
 *  깊이는 그리는 순서와 상관없이 가장 가까운 값이 남으므로 매번 전부 그린 것과 결과가 같다. */
const SIZE = 1024;
interface Seen { m: Float32Array; key: number; geo: number; still: number; base: boolean; frame: number }
type Caster = THREE.Mesh & { instanceMatrix?: THREE.BufferAttribute; count?: number };
export class ShadowMap {
  /** 끄면 매번 전부 그린다(비교용) */ static cache = true; /** 이만큼의 프레임 동안 안 움직이면 바탕으로 옮긴다 */ static rest = 30; /** 그림자는 가벼운 모델로 그린다 */ static light = true; draws = 0;
  private rt = target(); private base = target(); private seen = new Map<THREE.Object3D, Seen>(); private frame = 0; private fresh = false; private baseN = 0; private readonly bitBase: number; private readonly bitDyn: number;
  /** 거의 안 움직였을 때만 켠다. 모델을 새로 보낸 장면과 그림자를 그리는 장면을 나눠 부담을 고르게 한다 */ late = false; private owed = false; private owedBase = false;
  constructor(readonly cam: THREE.OrthographicCamera, readonly layer: number) { this.bitBase = 8 + layer * 2; this.bitDyn = 9 + layer * 2; }
  get texture() { return this.rt.depthTexture!; }
  /** 그래픽 장치를 잃었다 되찾으면 저장해 둔 그림자도 사라진다 */
  reset() { this.fresh = this.owed = this.owedBase = false; this.seen.clear(); }
  /** 장면의 행렬은 이미 갱신되어 있어야 한다 */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, casters: THREE.Mesh[]) {
    if (!ShadowMap.cache) { this.pass(r, scene, this.rt, this.layer, true); this.reset(); return; }
    const f = ++this.frame, mask = 1 << this.layer; let moved = !this.fresh, rebuild = !this.fresh, dyn = 0, inBase = 0;
    for (const c of casters as Caster[]) {
      if (!(c.layers.mask & mask)) continue; const g = c.geometry, key = (g.attributes.position as THREE.BufferAttribute).version + (c.instanceMatrix ? c.instanceMatrix.version + c.count! * 65536 : 0) + ((c.userData.rev as number | undefined) ?? 0), e = c.matrixWorld.elements; let s = this.seen.get(c), same = !!s && s.key === key && s.geo === g.id && s.frame === f - 1;
      if (!s) this.seen.set(c, (s = { m: new Float32Array(16), key, geo: g.id, still: 0, base: false, frame: f }));
      for (let i = 0; i < 16; i++) { const q = Math.fround(e[i]); if (s.m[i] !== q) { s.m[i] = q; same = false; } }
      s.key = key; s.geo = g.id; s.frame = f; s.still = same ? s.still + 1 : 0;
      if (!same) { moved = true; if (s.base) rebuild = true; } else if (!s.base && s.still >= ShadowMap.rest) rebuild = true;
    }
    for (const [c, s] of this.seen) { if (s.frame === f) continue; if (s.base) rebuild = true; moved = true; this.seen.delete(c); c.layers.disable(this.bitBase); c.layers.disable(this.bitDyn); } // 사라진 것
    if (!moved && !rebuild && !this.owed) return;
    if (this.late && !this.owed && this.fresh) { this.owed = true; this.owedBase = rebuild; return; }
    rebuild ||= this.owedBase; this.owed = this.owedBase = false;
    if (rebuild) for (const [c, s] of this.seen) { s.base = s.still >= ShadowMap.rest; if (s.base) { inBase++; c.layers.enable(this.bitBase); c.layers.disable(this.bitDyn); } else { c.layers.enable(this.bitDyn); c.layers.disable(this.bitBase); } }
    else for (const [c, s] of this.seen) if (!s.base) c.layers.enable(this.bitDyn);
    for (const s of this.seen.values()) if (!s.base) dyn++;
    if (rebuild) this.baseN = inBase;
    if (!this.baseN) this.pass(r, scene, this.rt, this.bitDyn, true); // 바탕이 비었으면 복사할 것도 없다
    else { if (rebuild) this.pass(r, scene, this.base, this.bitBase, true); r.initRenderTarget(this.rt); r.copyTextureToTexture(this.base.depthTexture!, this.rt.depthTexture!); if (dyn) this.pass(r, scene, this.rt, this.bitDyn, false); }
    this.fresh = true;
  }
  private pass(r: THREE.WebGLRenderer, scene: THREE.Scene, rt: THREE.WebGLRenderTarget, layer: number, clear: boolean) { this.draws++; this.cam.layers.set(layer); r.setRenderTarget(rt); if (clear) r.clear(true, true, false); const l: [THREE.Mesh, THREE.BufferGeometry][] = []; if (ShadowMap.light) for (const c of this.seen.keys() as Iterable<THREE.Mesh>) { const g = c.geometry, s = shade(g); if (s) { l.push([c, g]); c.geometry = s; } } r.render(scene, this.cam); for (const [c, g] of l) c.geometry = g; }
}
/** 같은 꼭짓점을 쓰되 삼각형만 적은 그림자용 메시 */
const shades = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function shade(g: THREE.BufferGeometry) {
  const x = g.userData.shade as Uint16Array | undefined; if (!x) return null; let s = shades.get(g);
  if (!s) { s = new THREE.BufferGeometry(); for (const k of ['position', 'skinIndex', 'skinWeight']) if (g.attributes[k]) s.setAttribute(k, g.attributes[k]); s.setIndex(new THREE.BufferAttribute(x, 1)); shades.set(g, s); g.addEventListener('dispose', () => { s!.dispose(); shades.delete(g); }); }
  return s;
}
function target() { return new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
