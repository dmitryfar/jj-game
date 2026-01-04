export type Dir = -1 | 1;

export interface HoleSeed {
  row: number;     // 0..6 only (7 is ground)
  x: number;       // 0..1 normalized screen width
  dir: Dir;        // -1 left, +1 right
  speedMul: number;
}

export interface HazardSeed {
  row: number;     // 0..6
  x: number;       // 0..1 normalized screen width
  type: number;    // used to tint/skin
}

export interface LevelConfig {
  stage: number;          // 1..20
  holeBaseSpeed: number;  // px/s
  hazardSpeed: number;    // px/s

  startHoles: HoleSeed[];
  spawnPlan: HoleSeed[];
  hazards: HazardSeed[];
}

const HOLE_PRESETS: HoleSeed[] = [
  { row: 0, x: 0.18, dir:  1, speedMul: 1.00 },
  { row: 1, x: 0.55, dir: -1, speedMul: 0.92 },
  { row: 2, x: 0.82, dir:  1, speedMul: 1.08 },
  { row: 3, x: 0.34, dir: -1, speedMul: 0.96 },
  { row: 4, x: 0.71, dir:  1, speedMul: 1.04 },
  { row: 5, x: 0.26, dir: -1, speedMul: 0.88 },
  { row: 6, x: 0.63, dir:  1, speedMul: 1.00 },

  { row: 0, x: 0.40, dir: -1, speedMul: 0.96 },
  { row: 1, x: 0.76, dir:  1, speedMul: 1.04 },
  { row: 2, x: 0.24, dir: -1, speedMul: 0.92 },
  { row: 3, x: 0.90, dir:  1, speedMul: 1.08 },
  { row: 4, x: 0.47, dir: -1, speedMul: 1.00 },
  { row: 5, x: 0.66, dir:  1, speedMul: 0.88 },
  { row: 6, x: 0.32, dir: -1, speedMul: 1.04 },

  { row: 0, x: 0.70, dir:  1, speedMul: 1.08 },
  { row: 1, x: 0.30, dir: -1, speedMul: 0.88 },
  { row: 2, x: 0.58, dir:  1, speedMul: 1.00 },
  { row: 3, x: 0.12, dir: -1, speedMul: 0.96 },
  { row: 4, x: 0.86, dir:  1, speedMul: 0.92 },
  { row: 5, x: 0.44, dir: -1, speedMul: 1.04 },
  { row: 6, x: 0.78, dir:  1, speedMul: 1.00 },
];

const HOLE_SPAWN_PLAN: HoleSeed[] = [
  { row: 5, x: 0.15, dir: -1, speedMul: 1.00 },
  { row: 4, x: 0.88, dir:  1, speedMul: 0.96 },
  { row: 3, x: 0.52, dir: -1, speedMul: 1.04 },
  { row: 2, x: 0.72, dir:  1, speedMul: 0.92 },
  { row: 1, x: 0.28, dir: -1, speedMul: 1.08 },
  { row: 6, x: 0.61, dir:  1, speedMul: 0.88 },
  { row: 0, x: 0.40, dir: -1, speedMul: 1.00 },
  { row: 2, x: 0.08, dir:  1, speedMul: 0.96 },
  { row: 4, x: 0.33, dir: -1, speedMul: 1.04 },
  { row: 1, x: 0.95, dir:  1, speedMul: 0.92 },
];

const HAZARD_PRESETS_20: HazardSeed[] = [
  { row: 5, x: 0.90, type: 0 },
  { row: 3, x: 0.62, type: 1 },
  { row: 1, x: 0.30, type: 2 },
  { row: 6, x: 0.75, type: 0 },
  { row: 2, x: 0.15, type: 3 },
  { row: 4, x: 0.50, type: 4 },
  { row: 0, x: 0.85, type: 1 },
  { row: 5, x: 0.35, type: 5 },
  { row: 2, x: 0.65, type: 0 },
  { row: 4, x: 0.25, type: 2 },
  { row: 1, x: 0.80, type: 3 },
  { row: 6, x: 0.45, type: 4 },
  { row: 3, x: 0.10, type: 1 },
  { row: 0, x: 0.55, type: 5 },
  { row: 5, x: 0.18, type: 2 },
  { row: 2, x: 0.92, type: 3 },
  { row: 4, x: 0.72, type: 0 },
  { row: 1, x: 0.50, type: 4 },
  { row: 6, x: 0.22, type: 5 },
  { row: 3, x: 0.78, type: 1 },
];

function rotate<T>(arr: T[], offset: number): T[] {
  const n = arr.length;
  const k = ((offset % n) + n) % n;
  return arr.slice(k).concat(arr.slice(0, k));
}

function makeLevel(stage: number): LevelConfig {
  const holeCount = 5 + Math.floor(stage / 2);
  const holeBaseSpeed = 200 + (stage - 1) * 12;

  // IMPORTANT: hazardSpeed should match player speed in the scene. We will override in scene.ts using PLAYER_SPEED.
  const hazardSpeed = 200;

  const holesRot = rotate(HOLE_PRESETS, stage * 2);
  const startHoles = holesRot.slice(0, holeCount);
  const spawnPlan = rotate(HOLE_SPAWN_PLAN, stage);

  const hazardCount = Math.max(0, Math.min(stage - 1, 20));
  const hazards = HAZARD_PRESETS_20.slice(0, hazardCount);

  return { stage, holeBaseSpeed, hazardSpeed, startHoles, spawnPlan, hazards };
}

export function hazardCountForStage(stage: number, maxHazards: number) {
  // stage: 1..∞
  return Math.max(0, Math.min(stage - 1, maxHazards));
}

export const LEVELS_21: LevelConfig[] = Array.from({ length: 21 }, (_, i) => makeLevel(i + 1));
