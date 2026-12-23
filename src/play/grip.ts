import * as THREE from 'three';
import { SQ } from '../scene/table';
/** 손가락과 기물 사이의 간격을 기억해 두고 1:1 로 따라가게 한다. 자리는 모두 보드 위(x, z)의 점이다. */
export class Grip {
  private off = new THREE.Vector3(); private g = new THREE.Vector3();
  /** 잡는 순간. foot 은 기물이 선 자리, g 는 손가락이 가리키는 보드 위의 점 */
  start(foot: THREE.Vector3, g: THREE.Vector3) { this.g.copy(g).setY(0); this.off.copy(foot).setY(0).sub(this.g); }
  /** 카메라가 움직여 손가락이 가리키는 점이 달라졌다. 손가락은 가만히 있으니 기물도 그대로 둔다 */
  camera(g: THREE.Vector3) { this.off.add(this.g); this.g.copy(g).setY(0); this.off.sub(this.g); }
  /** 손가락이 움직인 만큼 따라간다. 간격이 rest 보다 벌어져 있으면 움직인 거리에 비례해 조금씩만 좁힌다. 가만히 있으면 좁히지 않는다 */
  move(g: THREE.Vector3, rest: number) { const d = Math.hypot(g.x - this.g.x, g.z - this.g.z), l = this.off.length(); this.g.copy(g).setY(0); if (l > rest) this.off.multiplyScalar((rest + (l - rest) * Math.exp(-d / (0.7 * SQ))) / l); }
  /** 기물이 설 자리 */
  foot(out: THREE.Vector3) { return out.copy(this.g).add(this.off); }
}
/** 놓일 칸: 기물 바로 밑의 칸. 갈 수 없는 칸이면 가장자리에 닿을 만큼 가까운 유효 칸으로 보정하고, 떠나온 칸 위라면 -1(취소) */
export function under(p: THREE.Vector3, from: THREE.Vector3, to: { sq: number; p: THREE.Vector3 }[]): number {
  const inside = (c: THREE.Vector3) => Math.abs(p.x - c.x) <= SQ / 2 && Math.abs(p.z - c.z) <= SQ / 2; if (inside(from)) return -1;
  let best = -1, bd = SQ * 0.78; for (const t of to) { if (inside(t.p)) return t.sq; const d = Math.hypot(p.x - t.p.x, p.z - t.p.z); if (d < bd) { bd = d; best = t.sq; } } return best;
}
