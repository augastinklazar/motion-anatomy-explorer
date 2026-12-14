import type { SceneModule } from '../engine/types';
import { bentoStaggerScene } from './bentoStagger';
import { orbitalArcScene } from './orbitalArc';
import { swissTitleScene } from './swissTitle';

export const SCENES: SceneModule[] = [
  swissTitleScene,
  bentoStaggerScene,
  orbitalArcScene,
];
