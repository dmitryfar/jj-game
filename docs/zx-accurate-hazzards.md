**готовая “точная” инструкция**.
Последовательно внести правки в проект на Phaser + Vite, используя **табличный `LevelConfig` на 20 уровней (без RNG)** и реализовать **hazards/монстров строго по ZX-логике** (рост числа монстров, движение справа→налево, wrap + переход на ряд выше, детерминированные стартовые позиции дырок/монстров, конец игры после 20 hazards).

---

## INSTRUCTION FOR CLAUDE OPUS 4.5: Implement ZX-accurate hazards + deterministic level patterns (Phaser/Vite)

### Goal

You must modify the existing Phaser scene (`scene.ts`) to implement:

1. **Deterministic level patterns** for moving holes/gaps (no random at runtime).
2. **Hazards (monsters/enemies)** where **level N has exactly N hazards**, up to **MAX=20**, then **end game** after completing level 20.
3. Hazards must move **right → left only**, and when they exit the left side, they **wrap to the right** and also **move one platform row up** (row index decreases, wrap 0→6).
4. **Collision** hazard ↔ player kills player (life lost) in `PLAY` and also while `STUN` (cry delay after falling).
5. When the player respawns after losing a life, holes and hazards reset to the **same deterministic positions** for that stage.
6. When a stage is completed, show a “NEXT LEVEL – N HAZARD(S)” card before starting the next stage. After stage 20 completion show “After jumping the very last gap. - WELL DONE”.

You must implement it strictly via **table-based LevelConfig** (no RNG) so that each stage always starts with the same layout.

---

## Files to create / modify

### 1) Create `src/levelConfig.ts`

Create a module exporting `LEVELS_20` with 20 `LevelConfig` objects (table-based, no RNG). Use EXACT content below (or functionally identical). Do not introduce any random generation at runtime.

> Put this content in `src/levelConfig.ts`:

```ts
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
  const holeBaseSpeed = 70 + (stage - 1) * 12;

  // IMPORTANT: hazardSpeed should match player speed in the scene. We will override in scene.ts using PLAYER_SPEED.
  const hazardSpeed = 200;

  const holesRot = rotate(HOLE_PRESETS, stage * 2);
  const startHoles = holesRot.slice(0, holeCount);
  const spawnPlan = rotate(HOLE_SPAWN_PLAN, stage);

  const hazards = HAZARD_PRESETS_20.slice(0, stage);

  return { stage, holeBaseSpeed, hazardSpeed, startHoles, spawnPlan, hazards };
}

export const LEVELS_20: LevelConfig[] = Array.from({ length: 20 }, (_, i) => makeLevel(i + 1));
```

---

## 2) Modify `scene.ts` (the main work)

You must implement the following changes inside `scene.ts`.

### 2.1 Import LevelConfig

At the top:

```ts
import { LEVELS_20 } from './levelConfig';
```

(adjust relative path to match your folder layout)

### 2.2 Add hazard data structures

Add below existing `interface Hole`:

```ts
interface Hazard {
  id: number;
  row: number;     // 0..6
  x: number;
  speed: number;   // px/s
  w: number;
  h: number;
  sprite: Phaser.GameObjects.Sprite;
}
```

Inside `GameScene` class fields add:

```ts
private hazards: Hazard[] = [];
private readonly MAX_HAZARDS = 20;
private holeSpawnIndex = 0;

// short card between levels
private readonly LEVEL_CARD_MS = 1200;
```

### 2.3 Create hazard texture (if you don't have sprites)

Add method:

```ts
private createHazardTexture() {
  if (this.textures.exists('hazard')) return;
  const g = this.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0xffffff, 1);
  g.fillRect(2, 4, 12, 10);
  g.fillStyle(0x000000, 1);
  g.fillRect(5, 7, 2, 2);
  g.fillRect(9, 7, 2, 2);
  g.generateTexture('hazard', 16, 16);
  g.destroy();
}
```

Call it in `create()` after existing texture creations:

```ts
this.createHazardTexture();
```

### 2.4 Deterministic holes: rewrite initHoles() to use LEVELS_20 table only

**Remove all Phaser.Math.Between / random usage in initHoles().**
Implement initHoles based only on current stage config:

Rules:

* Stage is `this.stage` (1..20).
* Use `const level = LEVELS_20[this.stage - 1];`
* For each `HoleSeed` in `level.startHoles`, create a hole:

  * `hole.row = seed.row`
  * `hole.x = seed.x * width`
  * `hole.direction = seed.dir`
  * `hole.speed = level.holeBaseSpeed * seed.speedMul`
* Ensure holeCount matches exactly `level.startHoles.length`.

Also: set `this.holeSpawnIndex = 0;` in initHoles() so spawn plan restarts deterministically whenever the level restarts (new life or new stage).

### 2.5 Deterministic spawnNewHole(): use spawnPlan cyclically

If your scene currently calls `spawnNewHole()` (e.g. on successful jump):

* **Do NOT use RNG**.
* Use:

  ```ts
  const level = LEVELS_20[this.stage - 1];
  const seed = level.spawnPlan[this.holeSpawnIndex++ % level.spawnPlan.length];
  ```
* Spawn the hole exactly at:

  * `row = seed.row`
  * `x = seed.x * width`
  * `dir = seed.dir`
  * `speed = level.holeBaseSpeed * seed.speedMul`
* Keep your existing constraint “only spawn if holes < MAX_HOLES”, but the position must be the seed.

If you decide that “new hole spawning” should not exist (optional), you may disable its call, but then you must ensure gameplay still works. Prefer keeping it and making it deterministic via spawnPlan.

### 2.6 Implement hazards init based on LevelConfig

Create method `initHazards()`:

Requirements:

* Destroy old sprites, reset `this.hazards=[]`.
* Determine `const n = Math.min(this.stage, this.MAX_HAZARDS);`
* Use `const level = LEVELS_20[this.stage - 1];`
* Speed must equal player speed: `const speed = this.PLAYER_SPEED;` (ignore level.hazardSpeed).
* For i in [0..n-1], use `level.hazards[i]`:

  * `row = seed.row`
  * `x = seed.x * width`
  * `type = seed.type` -> choose tint from palette array by type
* Create sprite at `(x, this.rowYs[row] - 8)` using texture `'hazard'`, set depth above platforms.

Example palette:

```ts
const palette = [0xff00ff, 0x00ff00, 0xff0000, 0x00ffff, 0xffff00, 0xffffff];
```

### 2.7 Update hazards every frame: move left, wrap to right, row up

Add `updateHazards(dt:number)`:

Rules:

* For each hazard:

  * `hz.x -= hz.speed * dt`
  * if `hz.x < -hz.w/2`:

    * `hz.x = width + hz.w/2`
    * `hz.row = (hz.row - 1 + this.GROUND_ROW) % this.GROUND_ROW`  // 0..6
* Update sprite position to `y = this.rowYs[hz.row] - 8`.

Call `updateHazards(dt)` in `update()` every tick (same place you update holes).

### 2.8 Hazard collision with player (kills life)

Add `checkHazardCollisions()`:

Rules:

* Only check if `this.mode === 'PLAY' || this.mode === 'STUN'`.
* Hazards only on rows 0..6; if playerRow >= 7 return.
* Collision check:

  * must be same row: `hz.row === this.playerRow`
  * horizontal overlap: `abs(hz.x - this.playerX) < (PLAYER_W/2 + hz.w/2 - 2)`
* On collision: call `this.loseLife();` and return immediately.

Call `checkHazardCollisions()`:

* in `PLAY` after hole collision check
* in `STUN` each frame as well

### 2.9 Stage transitions: NEXT LEVEL card + end after 20 hazards

Rewrite `completeStage()`:

Required behavior:

1. Increment stage: `this.stage++`
2. If `this.stage > this.MAX_HAZARDS`:

   * set mode `WIN`
   * display text:

     ```
     After jumping the very
     last gap.
          - WELL DONE
     Press ENTER
     ```
   * Do not init next level.
3. Else:

   * set mode `TRANSITION`
   * show card:
     `NEXT LEVEL - ${this.stage} HAZARD` if stage==1 else `HAZARDS`
   * wait `LEVEL_CARD_MS`, then:

     * hide message
     * respawn player
     * initHoles() and initHazards() (deterministic)
     * set mode `PLAY`

### 2.10 Life loss transition must reset deterministic layout

In `loseLife()` when you do delayed respawn, you MUST also reset holes/hazards deterministically:

* Call `initHoles()` and `initHazards()` before respawn or right after, but in the same delayed callback.
* Ensure `holeSpawnIndex` is reset by initHoles().

### 2.11 Starting a run

In `startRun()` or where you start gameplay from menu:

* After setting stage=1, score=0, etc:

  * call `initHoles()`
  * call `initHazards()`
  * call `respawnPlayer()`
  * set mode `PLAY`

### 2.12 Ensure no random remains for holes/hazards

Search entire `scene.ts` for:

* `Phaser.Math.Between`
* `Math.random`
* any other RNG usage affecting holes/hazards spawn positions or directions
  Replace with table config calls above. (UI effects are okay but better avoid.)

---

## 3) Testing / Acceptance checklist

You must verify the following behaviors (manual run in browser is fine):

1. Stage 1 spawns exactly 1 hazard; stage 2 spawns 2; ...; stage 20 spawns 20.
2. Hazards always move right→left. Never move right.
3. When a hazard crosses left boundary, it reappears at right boundary and row decreases by 1 (wrap 0→6).
4. Player collision with hazard kills player in PLAY and also while STUN (cry delay).
5. After losing a life, stage does not change, and holes/hazards restart at same deterministic positions for that stage.
6. After completing stage 20, the game shows WELL DONE message and does not start stage 21.
7. Starting the game again shows exactly same stage layouts (no RNG).

---

## 4) Notes / constraints

* Do not break existing movement, hole wrap-row logic, scoring, or rendering.
* Keep hazard collision simple AABB on X + same row (like ZX feel).
* Keep performance okay even at 20 hazards.
* All new functions must be inside the `GameScene` class, consistent style with existing code.
* Do not introduce new external dependencies.

---
