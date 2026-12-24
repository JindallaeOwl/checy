/** 모든 소리를 그 자리에서 합성한다. 타격은 저음 충격 + 재질 마찰 + 파편 잔향 세 겹. */
const r = (a: number, b: number) => a + (b - a) * Math.random();
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private amb!: GainNode; private rev!: GainNode; private noise!: AudioBuffer; private wind!: { g: GainNode; f: BiquadFilterNode; g2: GainNode }; private drone!: { g: GainNode; o: OscillatorNode[]; ten: GainNode }; on = true; vibrate = true; private creak = 6; private lastTick = 0;
  /** 첫 터치 안에서 불러야 한다 */
  start() {
    if (this.c) { void this.c.resume(); return; } const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!A) return;
    try { const c = (this.c = new A()); this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; this.out = c.createGain(); this.out.gain.value = this.on ? 0.9 : 0; this.out.connect(comp).connect(c.destination);
      const ir = c.createBuffer(2, c.sampleRate * 1.7, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t); q[i] = lp * Math.pow(1 - t, 3.2); } } const cv = c.createConvolver(); cv.buffer = ir; this.rev = c.createGain(); this.rev.gain.value = 0.5; this.rev.connect(cv).connect(this.out);
      this.amb = c.createGain(); this.amb.connect(this.out);
      const loop = (f: number, q: number, type: BiquadFilterType) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.amb); s.start(0, Math.random() * 2); return { b, g }; };
      const w = loop(320, 0.7, 'bandpass'), h = loop(1150, 7, 'bandpass'); this.wind = { g: w.g, f: w.b, g2: h.g };
      const g = c.createGain(), ten = c.createGain(); g.gain.value = 0; ten.gain.value = 0; const o = [[49, g], [49.35, g], [73.6, g], [77.8, ten], [155.4, ten]].map(([f, to]) => { const q = c.createOscillator(); q.type = (f as number) > 70 ? 'sine' : 'triangle'; q.frequency.value = f as number; const a = c.createGain(); a.gain.value = 0.3; q.connect(a).connect(to as GainNode); q.start(); return q; }); g.connect(this.amb); ten.connect(this.amb); this.drone = { g, o, ten };
    } catch (e) { console.warn('소리를 켤 수 없다', e); this.c = null; }
  }
  mute(on: boolean) { this.on = on; if (this.c) this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.c.currentTime, 0.03); }
  pause(p: boolean) { if (this.c) void (p ? this.c.suspend() : this.c.resume()); }
  buzz(p: number | number[]) { if (this.vibrate && navigator.vibrate) try { navigator.vibrate(p); } catch { /* 막힌 환경 */ } }
  /** 배경: storm 눈보라, tension 불리함 0..1, still 바람이 멎은 정도 */
  ambience(dt: number, storm: number, tension: number, still: number, t: number) {
    const c = this.c; if (!c) return; const n = c.currentTime, gust = 0.55 + 0.30 * Math.sin(t * 0.37) + 0.22 * Math.sin(t * 0.91 + 2), k = 1 - still;
    this.wind.g.gain.setTargetAtTime((0.085 * gust + 0.42 * storm) * k, n, 0.15); this.wind.f.frequency.setTargetAtTime(260 + 190 * gust + 420 * storm, n, 0.2); this.wind.g2.gain.setTargetAtTime((0.018 * gust * gust + 0.10 * storm) * k, n, 0.2);
    this.drone.g.gain.setTargetAtTime(0.055 + 0.05 * tension, n, 0.6); this.drone.ten.gain.setTargetAtTime(0.055 * tension * tension, n, 0.8); this.drone.o[1].frequency.setTargetAtTime(49.35 + tension * 1.6, n, 0.5);
    if ((this.creak -= dt) < 0) { this.creak = r(7, 17); this.wood(); }
  }
  /** 큰 타격 직전의 정적 */
  hush(sec = 0.1) { const c = this.c; if (!c) return; const g = this.amb.gain, n = c.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(0.0001, n + 0.012); g.setValueAtTime(0.0001, n + sec); g.linearRampToValueAtTime(1, n + sec + 0.35); }
  private env(g: number, a: number, d: number, at: number, wet: number) { const c = this.c!, e = c.createGain(); e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), at + a); e.gain.exponentialRampToValueAtTime(0.0001, at + a + d); e.connect(this.out); if (wet) { const w = c.createGain(); w.gain.value = wet; e.connect(w).connect(this.rev); } return e; }
  private hiss(type: BiquadFilterType, f0: number, f1: number, q: number, g: number, a: number, d: number, dt = 0, wet = 0) { const c = this.c; if (!c) return; const t = c.currentTime + dt, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.noise; s.playbackRate.value = r(0.85, 1.15); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d); s.connect(b).connect(this.env(g, a, d, t, wet)); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05); }
  private tone(f0: number, f1: number, g: number, a: number, d: number, dt = 0, wet = 0, type: OscillatorType = 'sine') { const c = this.c; if (!c) return; const t = c.currentTime + dt, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d); o.connect(this.env(g, a, d, t, wet)); o.start(t); o.stop(t + a + d + 0.05); }
  /** 돌끼리 부딪는 짧은 울림: 서로 어긋난 배음 몇 개 */
  private clack(f: number, g: number, dt = 0, wet = 0.2) { for (const [m, k, d] of [[1, 1, 0.055], [2.31, 0.6, 0.038], [3.87, 0.35, 0.024], [5.6, 0.2, 0.016]]) this.tone(f * m * r(0.985, 1.015), f * m * 0.97, g * k, 0.001, d * r(0.85, 1.25), dt, wet); }
  private wood() { const f = r(120, 210); for (let i = 0; i < 5; i++) this.tone(f * r(0.95, 1.3), f * r(0.7, 0.9), 0.014, 0.01, r(0.05, 0.12), i * r(0.05, 0.09), 0.5, 'sawtooth'); }
  pick(type: number) { const p = r(0.93, 1.07) * (1.25 - type * 0.06); this.hiss('bandpass', 2600 * p, 1300 * p, 2.5, 0.10, 0.004, 0.09); this.clack(1150 * p, 0.045); this.tone(150 * p, 210 * p, 0.05, 0.01, 0.09); this.buzz(6); }
  whoosh(k = 1) { this.hiss('bandpass', 380 * r(0.9, 1.1), 1500 * k, 1.4, 0.10 * k, 0.09, 0.10); }
  nope() { this.clack(620 * r(0.95, 1.05), 0.03); this.clack(540, 0.025, 0.06); this.buzz(4); }
  land(type: number, k = 1) { const p = r(0.94, 1.06), w = 0.7 + type * 0.09; this.tone(170 * p / w, 52, 0.42 * k * w, 0.001, 0.13 * w); this.clack(880 * p / w, 0.17 * k); this.hiss('lowpass', 3200 * p, 420, 0.7, 0.22 * k, 0.001, 0.07, 0, 0.3); this.hiss('highpass', 5200, 3200, 0.5, 0.035 * k, 0.01, 0.20, 0.015); this.buzz(Math.round(8 + 6 * k)); }
  /** 처형 타격. type 잡은 쪽 기물, combo 연속 수 */
  hit(type: number, victim: number, combo: number) {
    const up = Math.pow(1.105, Math.min(6, combo)), p = r(0.95, 1.05) * up, big = [0, 0.75, 1.0, 0.7, 1.25, 0.95, 1.6][type] * (1 + 0.06 * victim);
    this.tone((type === 6 ? 118 : 165) * p, 30, 0.75 * Math.min(1.3, big), 0.001, 0.22 + 0.16 * big, 0, 0.35); this.tone(62 * p, 34, 0.35 * big, 0.002, 0.35 + 0.2 * big);
    this.hiss('lowpass', 5200 * p, 260, 0.8, 0.42 * Math.min(1.3, big), 0.001, 0.12 + 0.10 * big, 0, 0.5); this.hiss('bandpass', 1500 * p, 600, 2.2, 0.20 * big, 0.002, 0.10, 0.012); if (type === 4) for (let i = 0; i < 4; i++) this.hiss('bandpass', r(500, 1100) * p, 300, 3, 0.18, 0.002, 0.08, 0.03 + i * 0.035);
    for (let i = 0; i < 7 + victim * 2; i++) { const t = 0.03 + Math.pow(Math.random(), 1.6) * 0.55; this.clack(r(1500, 4200) * p, 0.055 * (1 - t), t, 0.5); }
    this.buzz(type === 6 ? [30, 25, 90] : Math.round(22 + 26 * big + combo * 6));
  }
  tick(k: number) { const n = performance.now(); if (n - this.lastTick < 22) return; this.lastTick = n; this.clack(r(1700, 4600), 0.035 * k, 0, 0.35); }
  beam(combo: number) { const p = Math.pow(1.08, combo) * r(0.97, 1.03); for (const [f, g] of [[880, 0.12], [1318, 0.09], [1760, 0.06], [2637, 0.04]]) this.tone(f * p, f * p * 1.01, g, 0.004, 0.5, 0, 0.8); this.hiss('highpass', 3000, 9000, 1, 0.14, 0.01, 0.18, 0, 0.5); this.buzz(14); }
  slash(combo: number) { const p = Math.pow(1.08, combo) * r(0.96, 1.04); this.hiss('bandpass', 1400 * p, 8200 * p, 1.8, 0.42, 0.012, 0.10, 0, 0.6); this.tone(3300 * p, 3000 * p, 0.05, 0.002, 0.32, 0.03, 0.7); this.tone(4730 * p, 4500 * p, 0.03, 0.002, 0.26, 0.03, 0.7); this.buzz(10); }
  charge() { for (let i = 0; i < 5; i++) this.hiss('lowpass', 300 + i * 90, 140, 1, 0.12, 0.004, 0.035, i * 0.022); }
  heart(k: number) { this.tone(64, 38, 0.55 * k, 0.006, 0.14); this.tone(56, 34, 0.42 * k, 0.006, 0.16, 0.19); this.buzz([14, 150, 10]); }
  snuff(on: boolean) { this.hiss('bandpass', on ? 900 : 2400, on ? 2600 : 500, 1.4, 0.05, 0.03, on ? 0.20 : 0.13); }
  crack() { for (let i = 0; i < 9; i++) this.hiss('bandpass', r(300, 1700), 200, 4, 0.28, 0.001, r(0.03, 0.12), i * r(0.02, 0.06), 0.5); this.tone(80, 28, 0.6, 0.002, 0.7, 0, 0.4); this.buzz([40, 30, 40, 30, 80]); }
  shimmer() { for (let i = 0; i < 6; i++) this.tone(660 * Math.pow(1.335, i % 4) * r(0.99, 1.01), 700 * Math.pow(1.335, i % 4), 0.03, 0.02, 0.4, i * 0.05, 0.8); }
  avalanche() { this.hiss('lowpass', 60, 420, 0.7, 0.9, 2.2, 4.2, 0, 0.6); this.hiss('bandpass', 240, 900, 0.6, 0.30, 2.6, 3.6, 0.3, 0.6); this.tone(38, 27, 0.5, 1.6, 4.2); this.buzz([60, 40, 90, 40, 140, 40, 220]); }
  /** 장갑 낀 손뼉: 먹먹하고 느리다 */
  clap() { const p = r(0.92, 1.08); this.hiss('bandpass', 950 * p, 420 * p, 1.1, 0.34, 0.002, 0.075, 0, 0.55); this.hiss('lowpass', 420 * p, 160, 0.8, 0.26, 0.002, 0.10, 0, 0.3); this.tone(128 * p, 74, 0.16, 0.002, 0.09); }
  /** 손 위에 결정이 맺힌다 */
  crystal() { const p = r(0.97, 1.03); [1046, 1568, 2093, 2794, 3520].forEach((f, i) => this.tone(f * p, f * p * 1.004, 0.026 / (1 + i * 0.3), 0.12, 0.9, i * 0.10, 0.9)); this.hiss('highpass', 6000, 9000, 1, 0.012, 0.35, 0.7, 0, 0.8); }
  /** 결정이 손아귀에서 부서진다 */
  ice() { this.hiss('highpass', 3600, 2200, 0.7, 0.15, 0.001, 0.09, 0, 0.6); for (let i = 0; i < 9; i++) this.clack(r(2200, 5200), 0.05 * (1 - i / 11), i * r(0.012, 0.035), 0.6); this.tone(210, 90, 0.10, 0.002, 0.10); }
  /** 물건을 집어 든다. 재질마다 다르다 */
  lift(kind: number) { const p = r(0.93, 1.07); if (kind === 2 || kind === 1) { this.hiss('bandpass', 900 * p, 500, 2, 0.12, 0.004, 0.10); this.clack(420 * p, 0.05); } else if (kind === 3 || kind === 8) this.hiss('highpass', 3200 * p, 5200, 0.8, 0.05, 0.02, 0.10); else if (kind === 4 || kind === 6) { this.clack(1900 * p, 0.05, 0, 0.5); this.clack(2600 * p, 0.03, 0.03, 0.5); } else if (kind === 9) this.tone(1480 * p, 1470, 0.02, 0.002, 0.3, 0, 0.5); else { this.clack(1250 * p, 0.05); this.hiss('bandpass', 2400 * p, 1300, 2, 0.06, 0.004, 0.08); } this.buzz(5); }
  sand(sec: number) { this.hiss('highpass', 5200, 6400, 0.6, 0.040, 0.08, sec, 0, 0.3); for (let i = 0; i < 14; i++) this.hiss('bandpass', r(3500, 7000), 4000, 4, 0.02, 0.001, 0.02, i * sec / 14 + r(0, 0.03)); }
  /** 모래시계를 내려찍으면 시간이 멎는다 */
  freeze() { this.tone(132, 40, 0.65, 0.001, 0.26, 0, 0.4); this.clack(520, 0.20, 0, 0.5); this.hiss('lowpass', 2600, 240, 0.8, 0.34, 0.001, 0.12, 0, 0.5); for (const [f, g] of [[523, 0.05], [784, 0.045], [1047, 0.03], [1569, 0.018]]) this.tone(f * r(0.995, 1.005), f * 0.985, g, 0.35, 1.9, 0.02, 1); this.buzz([28, 40, 12]); }
  /** 돌판이 깨진다 */
  smash() { const p = r(0.94, 1.06); this.tone(148 * p, 27, 0.9, 0.001, 0.36, 0, 0.4); this.tone(1240 * p, 1180, 0.09, 0.001, 0.35, 0, 0.7); this.hiss('lowpass', 6200, 240, 0.8, 0.55, 0.001, 0.22, 0, 0.5); for (let i = 0; i < 16; i++) this.clack(r(700, 3000) * p, 0.07 * (1 - i / 20), 0.02 + Math.pow(Math.random(), 1.5) * 0.6, 0.45); this.buzz([55, 20, 30]); }
  splinter() { for (let i = 0; i < 8; i++) this.hiss('bandpass', r(700, 2600), 500, 5, 0.16, 0.001, r(0.02, 0.05), i * r(0.008, 0.03), 0.4); this.clack(480, 0.08, 0, 0.4); }
  scrape() { this.hiss('bandpass', 3000 * r(0.9, 1.1), 5200, 1.6, 0.26, 0.015, 0.085, 0, 0.2); for (let i = 0; i < 6; i++) this.hiss('highpass', 5200, 4000, 2, 0.10, 0.001, 0.012, i * 0.015); }
  ignite() { this.hiss('bandpass', 700, 3600, 0.9, 0.34, 0.02, 0.26, 0, 0.3); this.hiss('lowpass', 420, 180, 0.8, 0.20, 0.03, 0.30); for (let i = 0; i < 9; i++) this.hiss('highpass', r(3000, 6000), 3000, 3, 0.05, 0.001, 0.012, 0.15 + i * r(0.05, 0.11)); this.buzz(14); }
  squeeze() { for (let i = 0; i < 7; i++) this.hiss('bandpass', r(1500, 3400), 1200, 7, 0.10, 0.001, 0.018, i * r(0.014, 0.024), 0.4); this.tone(420, 610, 0.03, 0.03, 0.14, 0, 0.5, 'triangle'); this.buzz([6, 20, 6, 20, 6]); }
  frost() { for (let i = 0; i < 16; i++) this.clack(r(2400, 6200), 0.026 * (1 - i / 20), i * r(0.02, 0.05), 0.8); this.hiss('highpass', 7000, 4200, 0.8, 0.05, 0.12, 0.7, 0, 0.8); }
  thaw() { for (let i = 0; i < 9; i++) this.clack(r(1700, 4300), 0.045 * (1 - i / 11), i * r(0.01, 0.03), 0.6); this.hiss('highpass', 3800, 2400, 0.8, 0.08, 0.001, 0.10, 0, 0.5); }
  stitch(i: number) { const p = 1 + i * 0.12; this.hiss('bandpass', 1700 * p, 3300 * p, 3, 0.15, 0.03, 0.09, 0, 0.3); this.clack(1500 * p, 0.05, 0.01, 0.4); this.tone(190 * p, 240 * p, 0.06, 0.01, 0.10); this.buzz(8); }
  cork() { this.tone(300 * r(0.95, 1.05), 760, 0.22, 0.003, 0.06, 0, 0.4); this.hiss('bandpass', 1300, 700, 2, 0.12, 0.001, 0.04); }
  gulp() { const p = r(0.92, 1.08); this.tone(210 * p, 105, 0.24, 0.02, 0.10); this.tone(330 * p, 170, 0.10, 0.02, 0.07, 0.05); this.hiss('lowpass', 700, 300, 2, 0.12, 0.02, 0.10); this.buzz(10); }
  woozy() { for (const [f, d] of [[110, 0], [138.6, 0.05], [164.8, 0.1], [207.6, 0.18]]) this.tone(f, f * r(0.90, 1.12), 0.07, 0.25, 1.5, d, 0.9, 'triangle'); }
  glass() { const p = r(0.95, 1.05); this.hiss('highpass', 4200, 2600, 0.7, 0.36, 0.001, 0.10, 0, 0.6); for (let i = 0; i < 18; i++) this.tone(r(2200, 7600) * p, r(2200, 7000), 0.032 * (1 - i / 24), 0.001, r(0.05, 0.22), Math.pow(Math.random(), 1.5) * 0.45, 0.7); this.tone(260 * p, 90, 0.18, 0.001, 0.09); this.buzz([22, 18, 12]); }
  glint() { for (const [i, f] of [1320, 1980, 2640, 3960].entries()) this.tone(f * r(0.99, 1.01), f, 0.028, 0.10, 0.7, i * 0.05, 1); }
  hairline() { for (let i = 0; i < 6; i++) this.clack(r(3000, 6500), 0.08, i * r(0.006, 0.022), 0.6); this.buzz(9); }
  caw() { for (let k = 0; k < 2; k++) { const f = r(520, 600); for (const m of [1, 1.52, 2.1]) this.tone(f * m, f * m * 0.72, 0.055 / m, 0.02, 0.17, k * 0.27, 0.8, 'sawtooth'); this.hiss('bandpass', 1500, 950, 2.5, 0.16, 0.015, 0.17, k * 0.27, 0.7); } }
  flap() { this.hiss('bandpass', 480 * r(0.85, 1.15), 190, 0.9, 0.16, 0.03, 0.075, 0, 0.2); this.hiss('highpass', 2600, 1500, 0.6, 0.02, 0.02, 0.05); }
  /** 돌이 돌을 밀며 솟는다 */
  grind(sec: number) { this.hiss('lowpass', 210, 90, 1.2, 0.42 * Math.min(1, 0.4 + sec * 0.4), 0.10, sec, 0, 0.4); this.tone(46, 31, 0.30 * Math.min(1, sec), 0.12, sec); const n = Math.round(sec * 14); for (let i = 0; i < n; i++) { this.hiss('bandpass', r(240, 900), 200, 4, 0.13, 0.002, r(0.03, 0.09), (i / n) * sec + r(0, 0.05), 0.4); if (i % 3 === 0) this.clack(r(500, 1500), 0.030, (i / n) * sec, 0.4); } this.buzz(sec > 1 ? [30, 40, 40, 40, 60] : 18); }
  /** 능선이 일어설 때 멀리서 눈이 쓸려 내린다 */
  avalanche2() { this.hiss('lowpass', 90, 520, 0.7, 0.42, 0.9, 1.5, 0, 0.6); this.hiss('bandpass', 500, 1500, 0.6, 0.10, 1.0, 1.2, 0.2, 0.6); }
  /** 쇠가 쇠를 때린다. 칠수록 높아진다 */
  clang(i: number) { const p = Math.pow(1.09, i) * r(0.985, 1.015); this.tone(190 * p, 58, 0.50, 0.001, 0.14, 0, 0.3); for (const [f, g, d] of [[1180, 0.15, 0.55], [1873, 0.11, 0.42], [2960, 0.08, 0.30], [4410, 0.05, 0.18], [6120, 0.03, 0.10]]) this.tone(f * p, f * p * 0.995, g, 0.001, d, 0, 0.7); this.hiss('highpass', 5200, 3800, 0.8, 0.16, 0.001, 0.05, 0, 0.5); for (let k = 0; k < 6; k++) this.clack(r(2800, 6000), 0.022, 0.03 + r(0, 0.22), 0.5); this.buzz(18 + 8 * i); }
  /** 눈보라 한 자락 */
  gust(k: number) { this.hiss('bandpass', 340, 1300, 0.8, 0.46 * k, 0.28, 0.9, 0, 0.5); this.hiss('highpass', 2600, 5200, 0.6, 0.07 * k, 0.32, 0.8, 0.05, 0.5); this.tone(420 * r(0.95, 1.05), 610, 0.018 * k, 0.35, 0.7, 0.05, 0.9); }
  bell() { const p = r(0.995, 1.005); for (const [f, g, d] of [[1318, 0.16, 1.9], [2637, 0.09, 1.2], [3560, 0.07, 0.8], [5274, 0.03, 0.4], [659, 0.04, 1.4]]) this.tone(f * p, f * p * 0.999, g, 0.001, d, 0, 0.7); this.clack(900, 0.08); this.buzz(16); }
  defeat() { this.tone(98, 41, 0.4, 0.02, 2.4, 0, 0.7, 'triangle'); this.tone(103.8, 43, 0.3, 0.02, 2.6, 0.02, 0.7, 'triangle'); this.hiss('bandpass', 1800, 160, 0.8, 0.25, 0.1, 1.8, 0.1, 0.8); }
}
