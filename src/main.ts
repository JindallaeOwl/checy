import * as THREE from 'three';
import { Pipeline } from './render/pipeline';
import { pickResolution } from './render/resolution';
import { shared } from './render/shared';
import { makeSky } from './scene/sky';
import { makeTerrain } from './scene/terrain';
import { makeTrees } from './scene/trees';
import { Snowfall } from './scene/snowfall';
import { BOARD_TOP, FRAME } from './scene/table';
import { makeProps } from './scene/props';
import { loadBlobs, loadModels, loadShades } from './model/store';
import { KING } from './generated/king';
import { King } from './king/king';
import { MODELS } from './generated/models';
import { SHADES } from './generated/shade';
import { CameraRig, quatOf } from './camera/rig';
import { makePieces } from './scene/pieces';
import { makeThings } from './scene/things';
import { makePeak } from './scene/peak';
import { Caption } from './ui/caption';
import { Game } from './play/game';
import { Sound } from './audio/sound';
import { Prefs } from './ui/prefs';
import { Dev } from './ui/dev';

const canvas = document.getElementById('c') as HTMLCanvasElement;

function start() {
  const pipe = new Pipeline(canvas), scene = new THREE.Scene(), rig = new CameraRig(FRAME, BOARD_TOP);
  const sky = makeSky(), land = makeTerrain(), snow = new Snowfall();
  const { table, board, drifts, mine, theirs } = makeProps();
  pipe.cull = land.cull; scene.add(sky, land.group, makeTrees(), snow.points, table, board, drifts, mine.group, theirs.group);
  const king = new King(); scene.add(king.group);
  // 앞에 있는 것부터: 기물과 물건 → 탁자와 보드 → 왕 → 산과 하늘. 가려질 픽셀을 미리 걸러 낸다
  for (const [o, k] of [[table, 5], [board, 5], [drifts, 5], [king.group, 10]] as const) o.traverse((m) => { if ((m as THREE.Mesh).isMesh && !m.renderOrder) m.renderOrder = k; });
  mine.setLit(true, true);

  let laid = '';
  const layout = () => {
    const w = innerWidth, h = innerHeight, key = [w, h, devicePixelRatio, prefs.v.fine].join(); if (!w || !h || key === laid) return; laid = key; // 폰은 크기가 그대로여도 주소창 때문에 알려 온다
    const res = pickResolution(w, h, devicePixelRatio || 1, 600, prefs.v.fine ? 0 : 1);
    pipe.resize(res); rig.resize(res.w / res.h); game.spells.layout(res.w >= res.h); game.climb.layout(); caption.layout(res.cssW / res.w, w, res.w < res.h ? h * 0.035 : 14);
    if (res.w < res.h) mine.group.position.set(-0.128, 0, 0.445); else mine.group.position.set(-0.37, 0, 0.2); // 가로 화면에선 보드 앞이 잘리므로 옆자리로
    pipe.setDitherAnchors(quatOf(rig.poses.seat), quatOf(rig.poses.board));
  };
  const sound = new Sound(), prefs = new Prefs((k) => { if (k === 'sound') sound.mute(prefs.v.sound); if (k === 'vibrate') { sound.vibrate = prefs.v.vibrate; if (prefs.v.vibrate) sound.buzz(20); } if (k === 'shake') game.fx.shakeOn = prefs.v.shake; if (k === 'fine') layout(); }, () => dev.toggle());
  const caption = new Caption(), candles = (m: boolean) => { mine.setLit(m); theirs.setLit(!m); };
  const game = new Game(makePieces(), makeThings(), rig, king, { sound, flash: () => prefs.v.shake, say: (t) => caption.show(t), mirror: (eye, at, fov) => pipe.mirror(scene, eye, at, fov) }, candles, makePeak(), board); scene.add(game.root);
  sound.on = prefs.v.sound; sound.vibrate = prefs.v.vibrate; game.fx.shakeOn = prefs.v.shake;
  layout(); addEventListener('resize', layout); addEventListener('orientationchange', layout);

  // ---- 입력: 첫 터치 = 눈보라가 걷힘. 기물 탭/끌기 = 집기, 빈 곳 탭 = 고개를 들거나 숙이기, 빈 곳 끌기 = 둘러보기
  let storm = 1, clear = 1, stormTo = 1, begun = false;
  let ptr: { id: number; x: number; y: number; moved: boolean; game: boolean } | null = null;
  const open = () => { if (begun) return; begun = true; stormTo = 0; game.begin(); };
  const dev = new Dev(canvas, rig, game, () => pipe.res, () => { sound.start(); open(); });
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_TOP), ray = new THREE.Raycaster();
  const onBoard = (x: number, y: number) => {
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), rig.cam);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); return !!p && Math.max(Math.abs(p.x), Math.abs(p.z)) < FRAME;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (ptr) return; ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, game: false }; prefs.close();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트에는 포인터가 없다 */ }
    sound.start(); if (begun) ptr.game = game.down(e.clientX, e.clientY, e.pointerType === 'touch');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptr || e.pointerId !== ptr.id || !begun) return; if (ptr.game) { game.move(e.clientX, e.clientY); return; }
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; if (Math.hypot(dx, dy) > 8) ptr.moved = true;
    if (ptr.moved) { const k = 1.1 / Math.min(innerWidth, innerHeight); rig.lookTarget.set(soft(dx * k * 0.5, 0.3), soft(dy * k * 0.35, 0.14)); }
  });
  const up = (e: PointerEvent) => {
    if (!ptr || e.pointerId !== ptr.id) return; const p = ptr; ptr = null; rig.lookTarget.set(0, 0); sound.start(); // iOS 는 손을 뗄 때 소리를 허락한다
    if (p.game) { if (e.type === 'pointercancel') game.cancel(); else game.up(e.clientX, e.clientY); return; }
    if (p.moved || e.type === 'pointercancel') return;
    if (!begun) { open(); return; }
    if (game.phase === 'mine') rig.go(onBoard(e.clientX, e.clientY) ? 'board' : 'seat'); else game.tap();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  for (const ev of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart', 'touchmove']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

  // ---- 루프
  let time = 0, last = 0, raf = 0;
  const v = new THREE.Vector3();
  const glow = (i: number, at: THREE.Vector3, L: number, size: number) => {
    v.copy(at).applyMatrix4(rig.cam.matrixWorldInverse); const z = -v.z;
    v.applyMatrix4(rig.cam.projectionMatrix); const f = pipe.res.h / 2 / Math.tan((rig.cam.fov * Math.PI) / 360);
    pipe.uniforms.uGlow.value[i].set((v.x * 0.5 + 0.5) * pipe.res.w, (v.y * 0.5 + 0.5) * pipe.res.h, Math.max(1, (size * f) / Math.max(z, 0.1)), z > 0.1 ? L : 0);
    pipe.uniforms.uGlowD.value[i].set(z, 0);
  };
  const step = (wall: number) => {
    const real = dev.clock(wall), dt = real ? game.update(real, time, pipe.res.h) : 0; time += dt; shared.uTime.value = time;
    clear += (stormTo - clear) * (1 - Math.exp(-real * 2.1)); if (stormTo === 0 && clear < 0.004) clear = 0; storm = Math.max(clear, game.stormy);
    pipe.uniforms.uInvert.value = game.invert; pipe.uniforms.uDim.value = game.dim; shared.uAva.value = game.ava; shared.uNear.value += (game.climb.height01 - shared.uNear.value) * (1 - Math.exp(-real * 0.8)); const hush = Math.max(game.still, game.spells.frozen); king.calm = hush; pipe.uniforms.uWoozy.value = game.spells.woozy * (prefs.v.shake ? 1 : 0.25); rig.shake.copy(game.fx.shake); sound.ambience(real, storm, game.tension, hush, time);
    const jt = game.fx.jolt; board.position.y = jt.y; board.rotation.set(jt.rx, 0, jt.rz);
    pipe.uniforms.uStorm.value = storm * (0.86 + 0.14 * Math.sin(time * 0.7));
    rig.update(time, real); dev.frame(wall, dt);
    snow.update(dt * (1 - 0.92 * game.still) * (1 - game.spells.frozen), storm, pipe.res.h);
    const fl = king.update(time, dt, storm);
    pipe.shadows[1].late = king.slow;
    glow(0, mine.flamePos, mine.update(time, dt, storm) * 1.05, 0.13); glow(1, theirs.flamePos, theirs.update(time, dt, storm) * 1.05, 0.13);
    glow(2, king.firePos, fl * 1.25, 0.42); glow(3, king.gemPos, king.gemGlow * 0.55, 0.11); glow(4, game.spells.fireP, game.spells.fire * 1.1, 0.15);
    const su = (sky.material as THREE.ShaderMaterial).uniforms;
    v.copy(shared.uMoon.value).multiplyScalar(100).add(rig.cam.position).project(rig.cam);
    su.uMoonS.value.set((v.x * 0.5 + 0.5) * pipe.res.w, (v.y * 0.5 + 0.5) * pipe.res.h, (2 * Math.tan((rig.cam.fov * Math.PI) / 360)) / pipe.res.h);
    su.uPix.value = (2 * Math.tan((rig.cam.fov * Math.PI) / 360)) / pipe.res.h;
    pipe.render(scene, rig.cam);
  };
  const frame = (now: number) => { raf = requestAnimationFrame(frame); const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0)); last = now; step(dt); };
  const run = () => { cancelAnimationFrame(raf); sound.pause(document.hidden); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', run); run();

  // 스크린샷 도구(tools/shots.mjs)가 정해진 시각과 자세를 그대로 재현하는 데 쓴다
  if (import.meta.env.DEV) (window as any).__stage = {
    rig, pipe, shared, game, king, prefs, dev, step: (dt: number) => step(dt), halt: () => cancelAnimationFrame(raf), info: () => pipe.renderer.info,
    shot(o: { storm?: number; pose?: 'seat' | 'board' | 'foe' | 'close' | 'road'; time?: number; look?: [number, number] }) {
      cancelAnimationFrame(raf); storm = clear = stormTo = o.storm ?? 0; if (!begun && !storm) game.begin(); begun = true; if (o.pose) { rig.name = o.pose; } rig.resize(pipe.res.w / pipe.res.h);
      rig.lookTarget.set(...(o.look ?? [0, 0])); time = (o.time ?? 12) - 2; for (let i = 0; i < 60; i++) rig.update(time, 1 / 30); step(0.0001); time = o.time ?? 12; step(0.0001);
    },
  };
}
const soft = (x: number, m: number) => m * Math.tanh(x / m);
loadModels(MODELS).then(() => loadShades(SHADES)).catch((e) => console.warn('미리 구운 모델을 못 읽어 직접 굽는다', e)).then(() => loadBlobs(KING)).then(start).catch((e) => {
  console.error(e); canvas.style.display = 'none'; (document.getElementById('fail') as HTMLElement).style.display = 'grid';
});
