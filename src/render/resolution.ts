export interface Res { w: number; h: number; scale: number; cssW: number; cssH: number }
/** 짧은 변이 목표치에 (비율상) 가장 가까워지는 정수배를 고른다. */
export function pickResolution(cssW: number, cssH: number, dpr: number, target = 600, coarser = 0): Res {
  const dw = Math.max(1, Math.round(cssW * dpr)), dh = Math.max(1, Math.round(cssH * dpr));
  const short = Math.min(dw, dh);
  let scale = 1, best = Infinity;
  for (let s = 1; s <= 8; s++) {
    const e = Math.abs(Math.log(short / s / target));
    if (e < best - 1e-9) { best = e; scale = s; }
  }
  // 모니터에서는 도트가 커 보인다. 짧은 변이 560 아래로 떨어지면 한 단계 선명하게 그린다. 폰과 태블릿은 화소가 촘촘해 그대로 둔다
  if (dpr < 2 && scale > 1 && short / scale < 560) scale--;
  scale += coarser; // 사용자가 고른 '거침'은 어느 화면에서나 한 단계 굵다
  const w = Math.ceil(dw / scale), h = Math.ceil(dh / scale);
  return { w, h, scale, cssW: (w * scale) / dpr, cssH: (h * scale) / dpr };
}
