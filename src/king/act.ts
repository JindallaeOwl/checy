import type * as THREE from 'three';
import { RELAX, type HandPose, type V } from '../hand/rig';
import type { Pose } from './body';
import { REST_Q } from './gesture';
import { idlePose } from './runtime';
export { REST_Q };
/** 게임이 왕에게 시키는 한 순간의 몸짓. 옷이 다 계산된 뒤에 몸, 손, 든 기물이 한꺼번에 화면에 나온다 */
export interface Act { pose: Pose; q: [THREE.Quaternion, THREE.Quaternion]; fingers: [HandPose, HandPose]; /** 눈빛 0..1 */ aura?: number; /** 손 위에 뜬 결정: 자리와 크기 */ gem?: { p: V; k: number } | null; shown?: () => void }
export const idleAct = (t: number): Act => ({ pose: idlePose(t), q: REST_Q, fingers: [RELAX, RELAX] });
