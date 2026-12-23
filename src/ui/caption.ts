/** 물건을 한 번 눌렀을 때 나오는 짧은 설명. 화면과 같은 굵기의 점으로 찍는다 */
export const TEXT: Record<number, string> = {
  1: '뒤집으면 이번 차례에 한 번 더 둔다.\n덤으로 두는 수로는 왕을 잡을 수 없다.', 2: '빈칸 하나를 부순다.\n두 차례 동안 아무도 지나지 못한다.', 3: '불빛에 상대가 다음에 둘 수가 비친다.', 4: '상대 기물 하나를 다음 차례 동안 얼린다.\n왕은 얼지 않는다.', 5: '잃은 폰 하나를 처음 줄에 다시 세운다.',
  6: '내 기물 하나가 이번 차례에 나이트처럼도 뛴다.\n그렇게 왕을 잡을 수는 없다.', 7: '상대가 마지막에 쓴 물건을 그대로 따라 한다.', 8: '상대의 물건 하나를 물어 온다.', 9: '더 두지 않고 차례를 넘긴다.',
};
export class Caption {
  private c = document.createElement('canvas'); private live = document.createElement('p'); private text = ''; private px = 1; private bottom = 0; private w = 390;
  constructor() { this.c.id = 'say'; this.c.setAttribute('aria-hidden', 'true'); this.live.id = 'live'; this.live.setAttribute('aria-live', 'polite'); document.body.append(this.c, this.live); }
  /** px 는 화면의 점 하나가 css 로 몇 픽셀인지, bottom 은 아래에서 띄울 거리 */
  layout(px: number, w: number, bottom: number) { this.px = px; this.w = w; this.bottom = bottom; const t = this.text; this.text = ''; this.show(t); }
  show(t: string) {
    if (t === this.text) return; this.text = t; this.live.textContent = t.replace('\n', ' '); const c = this.c; c.style.opacity = t ? '1' : '0'; if (!t) return;
    const S = this.px, g = c.getContext('2d', { willReadFrequently: true })!, lines = t.split('\n'); let fs = Math.round(17 / S); const font = () => `600 ${fs}px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif`; g.font = font(); while (fs > 9 && Math.max(...lines.map((l) => g.measureText(l).width)) * S > this.w - 28) { fs--; g.font = font(); }
    const o = 3, W = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + o * 4, lh = Math.round(fs * 1.42), H = lh * lines.length + o * 2; c.width = W; c.height = H; g.font = font(); g.textAlign = 'center'; g.textBaseline = 'middle';
    // 글자를 1비트로 찍고 둘레를 어두운 테로 두른다
    lines.forEach((l, i) => g.fillText(l, W / 2, o + lh * (i + 0.5))); const I = g.getImageData(0, 0, W, H), on = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) on[i] = I.data[i * 4 + 3] > 118 ? 1 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let near = on[i]; for (let b = -o; b <= o && !near; b++) for (let a = -o; a <= o && !near; a++) if (a * a + b * b <= o * o + 1 && x + a >= 0 && x + a < W && y + b >= 0 && y + b < H && on[i + a + b * W]) near = 1; I.data.set(on[i] ? [229, 233, 244, 255] : near ? [15, 18, 32, 255] : [0, 0, 0, 0], i * 4); }
    g.putImageData(I, 0, 0); c.style.width = W * S + 'px'; c.style.height = H * S + 'px'; c.style.left = Math.round((this.w - W * S) / 2 / S) * S + 'px'; c.style.bottom = `calc(${this.bottom}px + env(safe-area-inset-bottom))`;
  }
}
