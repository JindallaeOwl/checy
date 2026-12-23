/** 구석의 작은 아이콘 하나. 누르면 네 가지 설정이 열리고, 길게 누르면 개발자 메뉴가 열리고 닫힌다. */
export interface PrefValues { sound: boolean; vibrate: boolean; shake: boolean; fine: boolean }
const KEY = 'silver-king-prefs', LABEL: [keyof PrefValues, string, string, string][] = [['sound', '소리', '켬', '끔'], ['vibrate', '진동', '켬', '끔'], ['shake', '흔들림과 번쩍임', '켬', '끔'], ['fine', '해상도', '선명', '거침']];
export class Prefs {
  readonly v: PrefValues; private panel: HTMLElement; private btn: HTMLButtonElement;
  constructor(change: (k: keyof PrefValues) => void, hold: () => void) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.v = { sound: true, vibrate: true, shake: !calm, fine: true };
    try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'); for (const [k] of LABEL) if (typeof o?.[k] === 'boolean') this.v[k] = o[k]; } catch { /* 저장소가 막힌 환경 */ }
    const b = (this.btn = document.createElement('button')); b.id = 'gear'; b.type = 'button'; b.setAttribute('aria-label', '설정'); b.setAttribute('aria-expanded', 'false'); b.innerHTML = '<i></i><i></i><i></i>';
    const p = (this.panel = document.createElement('div')); p.id = 'prefs'; p.hidden = true;
    const rows = LABEL.map(([k, name, on, off]) => { const r = document.createElement('button'), n = document.createElement('span'), s = document.createElement('b'); r.type = 'button'; n.textContent = name; const show = () => { s.textContent = this.v[k] ? on : off; r.setAttribute('aria-pressed', String(this.v[k])); }; show(); r.append(n, s);
      r.onclick = () => { this.v[k] = !this.v[k]; show(); try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* 저장소가 막힌 환경 */ } change(k); }; return r; });
    let timer = 0, held = false; const stop = () => clearTimeout(timer); b.onpointerdown = () => { held = false; stop(); timer = window.setTimeout(() => { held = true; this.close(); hold(); }, 600); }; b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
    p.append(...rows); b.onclick = () => { if (held) { held = false; return; } p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); }; document.body.append(p, b);
  }
  close() { this.panel.hidden = true; this.btn.setAttribute('aria-expanded', 'false'); }
}
