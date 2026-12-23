import { appendFileSync } from 'node:fs'; import * as THREE from 'three'; import { expect, it } from 'vitest'; import { act, hands, type Skin } from './skin';
import { solveJoints } from '../src/king/body'; import { KingActor } from '../src/play/actor'; import { lay, places } from '../src/play/shelf'; import { makeThings } from '../src/scene/things';
it.each(['loom', 'table'] as const)('%s: 손목이 옆으로 꺾이지 않고, 손바닥과 손끝이 탁자에 닿고, 물건과 겹치지 않는다', async (g) => {
  const A = new KingActor(), H = await hands(), T = makeThings(), at = places(true).his[0], things: number[][] = [], v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); A.gesture(g); let a = A.step(0, 1 / 24); for (let i = 1; i < 40; i++) a = A.step(i / 24, 1 / 24);
  for (let k = 1; k <= 8; k++) for (const [geo] of T.kinds[k].parts) { const P = geo.attributes.position; for (let i = 0; i < P.count; i += 11) { v.fromBufferAttribute(P, i).applyAxisAngle(Y, lay(T.kinds[k], -1, true)); things.push([v.x + at[0], v.z + at[1]]); } }
  for (let i = 0; i < 24; i++) things.push([0.375 + 0.047 * Math.cos(i * 0.262), -0.33 + 0.047 * Math.sin(i * 0.262)]); // 촛대
  const j = solveJoints(a.pose), V = act(H, a);
  for (const s of [0, 1] as const) { const l = new THREE.Vector3(...j.wr[s]).sub(new THREE.Vector3(...j.el[s])).normalize().applyQuaternion(a.q[s].clone().invert()), side = Math.atan2(l.x * (s ? -1 : 1), Math.hypot(l.y, l.z)) * 57.3, back = Math.atan2(-l.y, l.z) * 57.3;
    const low = (f: (q: Skin) => boolean) => Math.min(...V[s].filter(f).map((q) => q.p.y)) * 1000, palm = low((q) => q.b === 2 && q.l[2] > 0), front = low((q) => q.b === 2 && q.l[2] > 0.055), tips = [0, 1, 2, 3, 4].map((f) => low((q) => q.b === 5 + f * 3)), all = low((q) => q.b >= 2);
    let gap = 9; for (let i = 0; i < V[s].length; i += 5) { const { p, b } = V[s][i]; if (b >= 2) for (const [x, z] of things) gap = Math.min(gap, Math.hypot(p.x - x, p.z - z)); }
    if (process.env.PLANT_LOG) appendFileSync(process.env.PLANT_LOG, `${g}${s} 옆 꺾임 ${side.toFixed(0)}도, 젖힘 ${back.toFixed(0)}도, 손바닥 ${palm.toFixed(1)}mm, 손바닥 앞쪽 ${front.toFixed(1)}mm, 손끝 ${tips.map((x) => x.toFixed(1))}mm, 가장 낮은 곳 ${all.toFixed(1)}mm, 물건과 ${(gap * 1000).toFixed(0)}mm\n`);
    expect(Math.abs(side)).toBeLessThan(25); expect(back).toBeGreaterThan(5); expect(back).toBeLessThan(65); expect(Math.abs(palm)).toBeLessThan(2.5); expect(front).toBeLessThan(5); if (g === 'loom' || s) for (const t of tips) expect(Math.abs(t)).toBeLessThan(2.5); expect(all).toBeGreaterThan(-3); expect(gap * 1000).toBeGreaterThan(8); }
}, 60000);
