import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { solveJoints } from '../src/king/body';
import { flexOf, forearm, wrist } from '../src/king/wrist';
import { HAMMER, ICE, LIQUOR, MIRROR, NEEDLE } from '../src/game/items';
import { KingActor, type Job } from '../src/play/actor';
import type { GestureName } from '../src/king/gesture';
import { lay, places, Thing } from '../src/play/shelf';
import { HOLDS, useTrack } from '../src/play/uses';
import { squarePos } from '../src/scene/table';
import { makeThings } from '../src/scene/things';
/** 왕의 손목은 사람이 꺾고 비틀 수 있는 만큼만 움직이고, 한 장면에 확 돌지 않는다 */
import { chain, FINGERS } from '../src/hand/rig';
const M = makeThings(), NAME = ['', '모래시계', '망치', '성냥', '얼음', '실과 바늘', '술', '거울', '깃털'], D = 180 / Math.PI, at = (q: number) => squarePos(q & 7, q >> 3), no = () => {};
const aims = (k: number) => (k === HAMMER || k === ICE || k === LIQUOR ? [7, 27, 56] : k === NEEDLE ? [48, 55] : [-1]);
const using = (k: number, slot: number, to: number): Job => { const t = new Thing(M, k, 112, -1), p = places(true).his[slot]; t.place(new THREE.Vector3(p[0], 0, p[1]), lay(t.model, -1, true), slot); const track = useTrack(k, { side: -1, rest: t.spot(), to: to < 0 ? null : at(to), face: k === MIRROR ? new THREE.Vector3(-0.115, 0.335, -0.40) : new THREE.Vector3(-0.045, 0.655, -0.640), home: t.home, yaw: t.yaw }); return { type: 5, from: track.at(0).p, to: track.at(track.dur).p, cap: null, place: no, beat: no, landed: no, use: { hold: HOLDS[k], track, place: no, beat: no } }; };
const move = (type: number, a: number, b: number): Job => ({ type, from: at(a), to: at(b), cap: null, place: no, beat: no, landed: no });
const watch = (job: Job, from: GestureName | null, after: GestureName | null = null) => {
  const A = new KingActor(), top = { flex: 0, twist: 0, turn: 0, fAt: '', tAt: '', rAt: '' }; for (let i = 0; i < 6; i++) A.step(i / 24, 1 / 24); if (from) { A.gesture(from); for (let i = 0; i < 50; i++) A.step(1 + i / 24, 1 / 24); }
  A.play([job]); if (after) A.gesture(after); const last: (THREE.Quaternion | null)[] = [null, null]; let tail = 0;
  for (let n = 0; n < 200 && tail < 14; n++) { const a = A.step(4 + n / 24, 1 / 24), j = solveJoints(a.pose), st = (A as unknown as { stage: string }).stage + (A as unknown as { t: number }).t.toFixed(2); if (A.idle) tail++; for (const s of [0, 1] as const) { const w = wrist(forearm(j, s), a.q[s]), f = flexOf(w) * D, t = Math.abs(w.twist) * D, r = last[s] ? last[s]!.angleTo(a.q[s]) * D : 0; last[s] = a.q[s].clone(); if (f > top.flex) { top.flex = f; top.fAt = st; } if (t > top.twist) { top.twist = t; top.tAt = st + '/' + s; } if (r > top.turn) { top.turn = r; top.rAt = st; } } }
  return top;
};
const log: string[] = [], check = (name: string, r: ReturnType<typeof watch>, flex: number, twist: number, turn = 34) => { log.push(`${name}: 꺾임 ${r.flex.toFixed(0)}(${r.fAt}) 비틂 ${r.twist.toFixed(0)}(${r.tAt}) 한 장면 회전 ${r.turn.toFixed(0)}(${r.rAt})`); expect.soft(r.flex, name + ' 꺾임').toBeLessThan(flex); expect.soft(r.twist, name + ' 비틂').toBeLessThan(twist); expect.soft(r.turn, name + ' 회전').toBeLessThan(turn); };
it('여덟 물건: 어디 놓였든, 어떤 몸짓에서 시작하고 어떤 몸짓으로 이어지든 손목이 자연스럽다', () => {
  for (let k = 1; k <= 8; k++) for (const slot of [0, 2, 4]) for (const to of aims(k)) check(`${NAME[k]} 자리${slot} →${to}`, watch(using(k, slot, to), null), 90, k === HAMMER ? 106 : 90, k === HAMMER ? 50 : 34); // 망치는 내려치는 두 장면만 빠르고 크게 돈다
  for (let k = 1; k <= 8; k++) for (const g of ['invite', 'crystal', 'table', 'pray', 'halt'] as GestureName[]) check(`${NAME[k]} ←${g}`, watch(using(k, 1, aims(k)[0]), g, 'invite'), 90, 112, k === HAMMER ? 50 : 36); // 손바닥을 위로 한 자세는 비틂이 100도쯤 된다
}, 60000);
it('술: 어느 자리의 병이든 손가락이 병을 뚫지 않고 다가가, 엄지와 네 손가락으로 양쪽에서 감싸 쥔다', () => {
  const parts = makeThings().kinds[LIQUOR].parts, prof: number[] = []; for (const [g] of parts) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const b = Math.floor(P.getY(i) / 0.004); if (b >= 0) prof[b] = Math.max(prof[b] ?? 0, Math.hypot(P.getX(i), P.getZ(i))); } }
  for (const from of [null, 'invite', 'table'] as const) for (const slot of [0, 1, 2, 3, 4]) { const A = new KingActor(), job = using(LIQUOR, slot, 27), rest = job.use!.track.at(0).p; let held = false; job.use!.place = () => { held = true; }; for (let i = 0; i < 6; i++) A.step(i / 24, 1 / 24); if (from) { A.gesture(from); for (let i = 0; i < 30; i++) A.step(0.25 + i / 24, 1 / 24); } A.play([job]);
    for (let i = 0; i < 40 && !held; i++) { const a = A.step(2 + i / 24, 1 / 24), w = new THREE.Vector3(...solveJoints(a.pose).wr[0]), side: number[] = []; a.shown!();
      for (let f = 0; f < 5; f++) { const p = chain(f, a.fingers[0][f]).p; for (let k = 0; k < 3; k++) for (const u of [0, 0.5, 1]) { const v = new THREE.Vector3(...p[k].map((x, n) => x + (p[k + 1][n] - x) * u)).applyQuaternion(a.q[0]).add(w).sub(rest), h = Math.floor((v.y + 0.041) / 0.004); if (k === (f ? 1 : 2) && u === 1) side.push(v.z); const R = prof[h]; if (R) expect((Math.hypot(v.x, v.z) - R - (FINGERS[f].r[k] * (1 - u) + FINGERS[f].r[k + 1] * u)) * 1000, `${from} 자리 ${slot} 장면 ${i} 손가락 ${f}`).toBeGreaterThan(-7); } }
      if (held) { expect(side[0], '엄지는 왕 쪽').toBeLessThan(-0.005); for (const z of side.slice(1)) expect(z, '네 손가락은 앞쪽').toBeGreaterThan(0.005); } }
    expect(held).toBe(true); }
}, 30000);
it('기물을 둘 때도 마찬가지다', () => { for (const [t, a, b] of [[1, 52, 36], [1, 51, 35], [5, 59, 3], [2, 57, 42], [4, 63, 7]]) for (const g of [null, 'invite', 'pray'] as (GestureName | null)[]) check(`수 ${t} ${a}→${b} ←${g}`, watch(move(t, a, b), g), 95, 112); if (process.env.SLEEVE_LOG) appendFileSync(process.env.SLEEVE_LOG, log.join('\n') + '\n'); }, 60000);
