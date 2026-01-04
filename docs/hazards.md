**полная спека/инструкция для Claude Opus 4.5**, чтобы реализовать **“hazards / врагов”** по уровням в `scene.ts` (Phaser + Vite), **детерминированные паттерны** (без рандома при старте уровня), **рост количества врагов** и **конец игры на 20 hazards**. Нужно прямо по пунктам пройтись и внести правки в текущую сцену.

Основа “канона”: в оригинале Jumping Jack есть 8 “этажей” с движущимися дырками; если Джек падает — он на мгновение “оглушён” и уязвим, а также есть “Monsters”, число которых растёт с уровнями. 

---

## 0) Контекст текущего проекта (что уже есть в `scene.ts`)

В сцене уже реализовано:

* 8 рядов (`ROW_COUNT = 8`), платформы на рядах `0..6`, низ — “земля” `GROUND_ROW = 7`.
* Дырки (`holes`) двигаются, **при wrap-around меняют ряд** (направо → вниз, налево → вверх).
* Состояния игры (`mode`): `MENU`, `PLAY`, `STUN`, `JUMPING`, `FALLING`, `BONKING`, `TRANSITION`, `GAMEOVER`, `WIN`.
* `completeStage()` сейчас просто увеличивает stage и через таймер делает `respawnPlayer(); initHoles(); mode='PLAY';`
* `loseLife()` переводит в `TRANSITION` и затем (через delayedCall) восстанавливает игрока и продолжает stage.

Нужно добавить:

1. **Hazards (враги/монстры)**, число = номер уровня (1..20), максимум 20.
2. **Логика движения hazards**: **только справа → налево**, при уходе за левый край **wrap на правый** и **переход на уровень выше** (ряд уменьшается).
3. **Коллизии hazard ↔ игрок** (особенно важно в STUN).
4. **Детерминированные стартовые позиции** дырок и врагов на каждом уровне (одинаково при каждом старте уровня/жизни).
5. Экран “NEXT LEVEL – N HAZARD(S)” между уровнями и финальный экран после 20 hazards: “After jumping the very last gap. - WELL DONE”.

---

## 1) Термины и правила (что считать “hazard”)

**Hazard** = враг/монстр, который:

* Двигается по платформенным рядам `0..6`.
* Не прыгает, не меняет направление (всегда `direction = -1`).
* Может убить игрока при пересечении.
* Количество hazards на уровне = `stage` (но ограничено 20).
* После достижения `stage = 20` и прохождения уровня — игра завершается (WIN / END).

---

## 2) Требуемые данные и структуры

### 2.1. Интерфейс Hazard

Добавь рядом с `interface Hole`:

```ts
interface Hazard {
  id: number;
  row: number;          // 0..6
  x: number;            // позиция по X (центр)
  speed: number;        // пикс/сек
  w: number;            // ширина для коллизий
  h: number;            // высота для коллизий
  sprite: Phaser.GameObjects.Sprite;
}
```

### 2.2. Новые поля в `GameScene`

```ts
private hazards: Hazard[] = [];
private readonly MAX_HAZARDS = 20;

// Скорость hazards: по требованию “как у Джека”
private readonly HAZARD_SPEED = this.PLAYER_SPEED;

// (опционально) длительность межуровневого экрана
private readonly LEVEL_CARD_MS = 1200;
```

---

## 3) Детерминированность: никаких Phaser.Math.Between на старте уровня

Требование: “Линии/лунки/дырки должны иметь каждый раз при старте уровня одно и то же расположение”.

Это означает:

* `initHoles()` и `initHazards()` **не должны** использовать `Phaser.Math.Between()` напрямую.
* Вместо этого: либо **таблица LevelConfig[1..20]**, либо **seeded RNG** (детерминированный генератор по seed = stage).

### 3.1. Рекомендованный вариант: seeded RNG (без ручного набивания 20 таблиц)

Добавь в сцену утилиты (вниз файла, перед `shutdown()` или рядом с holes):

```ts
private mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

private seededInt(rng: () => number, min: number, max: number) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

private seededFloat(rng: () => number, min: number, max: number) {
  return rng() * (max - min) + min;
}
```

Seed делай так, чтобы:

* один и тот же `stage` → один и тот же набор стартовых x/рядов/скоростей;
* при рестарте жизни на том же stage — **снова то же самое**.

Пример:

```ts
const rng = this.mulberry32(0xC0FFEE + this.stage * 1337);
```

---

## 4) Реализация hazards: создание, движение, wrap + подъём на ряд выше

### 4.1. Создание текстуры hazards

Минимальный вариант (одна текстура “monster”, потом tint по id):

```ts
private createHazardTexture() {
  if (this.textures.exists('hazard')) return;

  const g = this.make.graphics({ x: 0, y: 0 });
  // простой “пиксельный монстр” 16x16/20x20 — как хочешь
  g.fillStyle(0xff00ff, 1);
  g.fillRect(2, 4, 12, 10);
  g.fillStyle(0x000000, 1);
  g.fillRect(5, 7, 2, 2);
  g.fillRect(9, 7, 2, 2);

  g.generateTexture('hazard', 16, 16);
  g.destroy();
}
```

В `create()` после `createPlayerTexture()` добавь `createHazardTexture()`.

### 4.2. initHazards(stage)

Добавь метод:

```ts
private initHazards() {
  // снести старые спрайты
  for (const hz of this.hazards) hz.sprite.destroy();
  this.hazards = [];

  const width = this.scale.width;

  // сколько hazards на этом уровне
  const count = Math.min(this.stage, this.MAX_HAZARDS);

  // детерминированный RNG для hazards
  const rng = this.mulberry32(0xBADC0DE + this.stage * 9001);

  // Стартовые правила:
  // - спавним справа (часть может быть чуть за экраном)
  // - распределяем по рядам 0..6
  // - скорость = PLAYER_SPEED (можно слегка варьировать, но тоже детерминированно)
  for (let i = 0; i < count; i++) {
    const row = this.seededInt(rng, 0, this.GROUND_ROW - 1); // 0..6
    const x = width + 30 + i * 60 + this.seededInt(rng, 0, 40); // ступеньками, чтобы не слипались
    const speed = this.HAZARD_SPEED; // строго “как Джек”

    const sprite = this.add.sprite(x, this.rowYs[row] - 8, 'hazard');
    sprite.setDepth(2000);

    // tint для разнообразия, детерминированно
    const palette = [0xff00ff, 0x00ff00, 0xff0000, 0x00ffff, 0xffff00, 0xffffff];
    sprite.setTint(palette[i % palette.length]);

    this.hazards.push({
      id: i,
      row,
      x,
      speed,
      w: 16,
      h: 16,
      sprite,
    });
  }
}
```

> Примечание: rowYs уже есть (строятся `buildRows()`), поэтому y hazards = `rowYs[row]` +/- смещение под визуал.

### 4.3. updateHazards(dt)

Добавь:

```ts
private updateHazards(dt: number) {
  const width = this.scale.width;

  for (const hz of this.hazards) {
    hz.x -= hz.speed * dt;

    // wrap: ушёл за левый край → появляется справа и поднимается на ряд выше
    if (hz.x < -hz.w / 2) {
      hz.x = width + hz.w / 2;

      // “уровень выше” = row - 1, с wrap по кругу
      hz.row = (hz.row - 1 + this.GROUND_ROW) % this.GROUND_ROW; // 0..6
    }

    hz.sprite.setPosition(hz.x, this.rowYs[hz.row] - 8);
  }
}
```

### 4.4. Где вызывать updateHazards

В `update()` сейчас сначала двигаются holes и рисуются платформы, потом switch по mode.

Сделай так:

* `updateHazards(dt)` вызывается **каждый кадр**, как и holes.
* Коллизии hazards проверяются, когда игрок “уязвим”.

Пример в `update()`:

```ts
this.updateHoles(dt);
this.updateHazards(dt);
this.drawPlatforms();
```

---

## 5) Коллизии игрок ↔ hazard

Требование: “враги” должны быть опасными, особенно пока Джек “плачет/оглушён”.

### 5.1. Правило уязвимости

* В `PLAY` — да.
* В `STUN` — да (это важно: stunned = vulnerable).
* В `JUMPING/FALLING/BONKING` — на твоё усмотрение. Рекомендация: **нет**, чтобы не ловить “несправедливые” смерти в воздухе.
* В `MENU/TRANSITION/WIN/GAMEOVER` — нет.

### 5.2. checkHazardCollisions()

```ts
private checkHazardCollisions() {
  // игрок должен стоять на платформе (ряд 0..7), но hazards только 0..6
  if (this.playerRow >= this.GROUND_ROW) return;

  // коллизии только в уязвимых режимах
  if (!(this.mode === 'PLAY' || this.mode === 'STUN')) return;

  const px = this.playerX;
  const prow = this.playerRow;

  // простая AABB по X + совпадение ряда
  const tol = 2;
  for (const hz of this.hazards) {
    if (hz.row !== prow) continue;

    const hitX = Math.abs(hz.x - px) < (this.PLAYER_W / 2 + hz.w / 2 - tol);
    if (hitX) {
      this.loseLife();
      return;
    }
  }
}
```

### 5.3. Где вызывать checkHazardCollisions()

В `update()`:

* в ветке `PLAY` после `checkHoleCollisions()`
* в ветке `STUN` (чтобы stunned мог умереть)
  Например:

```ts
case 'PLAY':
  this.updatePlayerMovement(dt);
  this.checkHoleCollisions();
  this.checkHazardCollisions();
  this.updatePlayerSprite();
  break;

case 'STUN':
  this.updateStun();
  this.checkHazardCollisions();
  this.updatePlayerSprite();
  break;
```

---

## 6) Уровни: рост hazards, “NEXT LEVEL – N HAZARD(S)”, конец на 20

### 6.1. Старт игры (stage=1)

В `startRun()` после `initHoles()` добавь `initHazards()`:

```ts
this.initHoles();
this.initHazards();
this.respawnPlayer();
```

### 6.2. Переход на следующий уровень

Переписать `completeStage()` так, чтобы:

1. `stage++`
2. если `stage > MAX_HAZARDS` → финальный экран (WIN) “WELL DONE”
3. иначе показать transition-card “NEXT LEVEL - N HAZARD(S)” на `LEVEL_CARD_MS`
4. затем `respawnPlayer(); initHoles(); initHazards(); mode='PLAY'`

Пример логики (псевдо):

```ts
private completeStage() {
  this.stage++;
  this.score += 100 * this.stage;

  if (this.stage > this.MAX_HAZARDS) {
    this.mode = 'WIN';
    this.showMessage('After jumping the very\nlast gap.\n\n- WELL DONE\n\nPress ENTER');
    return;
  }

  this.mode = 'TRANSITION';

  const n = this.stage;
  const label = n === 1 ? 'HAZARD' : 'HAZARDS';
  this.showMessage(`JUMPING JACK\n\nNEXT LEVEL - ${n} ${label}`);

  this.time.delayedCall(this.LEVEL_CARD_MS, () => {
    this.messageText.setVisible(false);
    this.respawnPlayer();
    this.initHoles();
    this.initHazards();
    this.mode = 'PLAY';
  });
}
```

> Если хочешь “балладу” как в ZX — добавь массив строк `BALLAD[stage]` и показывай ещё одну строку под NEXT LEVEL. Но для задачи hazards достаточно карточки.

### 6.3. “Максимум 20 hazards, затем конец игры”

Это ровно выполнено, если:

* на `stage=20` hazards=20
* при прохождении stage=20 (выход наверх) → `stage++` становится 21 → показываем финал и не запускаем новые уровни.

---

## 7) Сброс жизни: hazards и holes должны ресетиться детерминированно

Сейчас `loseLife()` после таймера делает respawn и продолжает. Надо, чтобы:

* hazards **не оставались “где попало”**, а возвращались к “старту уровня”, как ты хочешь “одно и то же расположение при старте”.

Поэтому в delayedCall внутри `loseLife()` (там где сейчас `respawnPlayer()` и т.п.) добавь:

```ts
this.initHoles();
this.initHazards();
this.respawnPlayer();
this.mode = 'PLAY';
```

Важно: **seeded RNG** обеспечит одинаковое расположение hazards/holes на каждом рестарте жизни.

---

## 8) Дырки/лунки: тоже сделать детерминированными (обязательно по твоему требованию)

Сейчас `initHoles()` использует `Phaser.Math.Between`, а `spawnNewHole()` тоже случайный.

Минимальный план:

1. Заменить рандом в `initHoles()` на seeded RNG с seed зависящим от stage.
2. Либо вообще отключить “рандомный spawnNewHole” (если он не обязателен), либо делать spawn тоже через детерминированный генератор (stageSeed + spawnCounter).

### 8.1. initHoles(): замена random на seeded RNG

Пример:

```ts
const rng = this.mulberry32(0xC0FFEE + this.stage * 1337);

x: this.seededInt(rng, 50, width - 50),
speed: speed + this.seededInt(rng, -15, 15),
direction: (this.seededInt(rng, 0, 1) === 0 ? 1 : -1) as 1|-1,
```

### 8.2. spawnNewHole(): либо убрать, либо сделать детерминированным

Самый простой вариант (если не критично для геймплея):

* Убрать/закомментировать вызов `this.spawnNewHole();` при прыжке.
* Оставить фиксированный набор дырок на уровень.

Если нужен spawn:

* завести `private holeSpawnIndex = 0;`
* rng для спавна: `mulberry32(0xFACE00 + stage * 777 + holeSpawnIndex * 31)`
* `holeSpawnIndex++` при каждом spawn
  Так ты получишь **всегда одинаковую последовательность** новых дырок на данном уровне.

---

## 9) Acceptance Criteria (чёткие критерии готовности)

Считать задачу выполненной, если:

1. На `stage=1` появляется **1 hazard**, на `stage=2` → **2 hazards**, …, на `stage=20` → **20 hazards**.
2. Hazards всегда двигаются **справа налево** и **никогда** не меняют направление.
3. Когда hazard уходит за левый край:

   * появляется справа,
   * поднимается на платформу “выше” (ряд `row-1`), с wrap `0 → 6`.
4. При столкновении игрока с hazard (в `PLAY` и `STUN`) — **сразу теряется жизнь**, идёт `TRANSITION`, затем:

   * игрок возрождается снизу,
   * hazards и holes стоят **строго в тех же позициях**, что и при старте этого stage.
5. При прохождении stage=20 и выходе наверх — игра показывает финальный текст в стиле скрина:
   “After jumping the very last gap. - WELL DONE”
   и больше уровни не запускаются.
6. При старте одного и того же stage (новая игра, потеря жизни, перезапуск) — **дырки и hazards на старте расположены одинаково** (детерминировано).

---

## 10) Что именно менять в твоём `scene.ts` (чеклист для агента)

1. Добавить `interface Hazard`, поля `hazards[]`, `MAX_HAZARDS`, `HAZARD_SPEED`, `LEVEL_CARD_MS`.
2. Добавить `createHazardTexture()`, вызвать её в `create()`.
3. Реализовать `initHazards()`, `updateHazards(dt)`, `checkHazardCollisions()`.
4. В `update()` вызывать `updateHazards(dt)` каждый кадр, а `checkHazardCollisions()` в `PLAY` и `STUN`.
5. В `startRun()` после `initHoles()` вызвать `initHazards()`.
6. В `completeStage()`:

   * stage++,
   * если stage > 20 → финал,
   * иначе transition-card “NEXT LEVEL - N HAZARD(S)” и затем `initHoles(); initHazards(); respawnPlayer(); mode='PLAY'`.
7. В `loseLife()` (delayedCall) добавить `initHoles(); initHazards(); respawnPlayer(); mode='PLAY'`.
8. Убрать рандом из `initHoles()` (и при необходимости `spawnNewHole()`), заменить на seeded RNG.

---
## 11) Примечания
- Seeded RNG можно реализовать прямо в сцене (как в п.3.3 и п.8.1).
- Если хочешь, можешь добавить в `Hazard` поле `type` для разных видов врагов, но для задачи это не обязательно.
- Для тестов можно временно увеличить скорость hazards, чтобы быстрее проверять коллизии и переходы уровней.
