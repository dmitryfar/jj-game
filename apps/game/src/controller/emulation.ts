// Эмуляция "oscillation" (лево→центр→право→центр→лево...) через dispatchEvent.
// Важно: в твоём App.tsx слушатели почти наверняка висят на window,
// поэтому диспатчить лучше на window, а не на document.

function sleep(ms: integer) {
  return new Promise((r) => setTimeout(r, ms));
}

function makeDeviceOrientationEvent({ alpha = 0, beta = 0, gamma = 0, absolute = false } = {}) {
  // 1) Пытаемся нормальный конструктор
  try {
    if (typeof DeviceOrientationEvent === "function") {
      return new DeviceOrientationEvent("deviceorientation", { alpha, beta, gamma, absolute });
    }
  } catch (_) {}

  // 2) Fallback: обычный Event + "подкладываем" поля
  const ev = new Event("deviceorientation");
  Object.defineProperty(ev, "alpha", { get: () => alpha });
  Object.defineProperty(ev, "beta", { get: () => beta });
  Object.defineProperty(ev, "gamma", { get: () => gamma });
  Object.defineProperty(ev, "absolute", { get: () => absolute });
  return ev;
}

function makeDeviceMotionEvent({
  ax = 0,
  ay = 0,
  az = 0,
  includeGravity = true,
  interval = 16,
} = {}) {
  // acceleration иногда null в реальности; для теста лучше давать и то и то
  const acceleration = { x: ax, y: ay, z: az };
  const accelerationIncludingGravity: DeviceMotionEventAccelerationInit | undefined = includeGravity ? { x: ax, y: ay, z: az } : undefined;

  try {
    if (typeof DeviceMotionEvent === "function") {
      return new DeviceMotionEvent("devicemotion", {
        acceleration,
        accelerationIncludingGravity,
        rotationRate: { alpha: 0, beta: 0, gamma: 0 },
        interval,
      });
    }
  } catch (_) {}

  const ev = new Event("devicemotion");
  Object.defineProperty(ev, "acceleration", { get: () => acceleration });
  Object.defineProperty(ev, "accelerationIncludingGravity", { get: () => accelerationIncludingGravity });
  Object.defineProperty(ev, "rotationRate", { get: () => ({ alpha: 0, beta: 0, gamma: 0 }) });
  Object.defineProperty(ev, "interval", { get: () => interval });
  return ev;
}

/**
 * Эмулирует "махание" в портрете:
 *  - gamma: -amp → 0 → +amp → 0 → -amp ...
 *  - accelX: меняется знаком на смене направления (помогает твоему canEmit)
 *
 * @param {object} opts
 * @param {number} opts.cycles          сколько "разворотов" (LEFT->RIGHT или RIGHT->LEFT)
 * @param {number} opts.amplitudeDeg    амплитуда gamma в градусах (должна быть > tiltThreshold)
 * @param {number} opts.betaDeg         beta (обычно 0)
 * @param {number} opts.stepMs          задержка между шагами
 * @param {number} opts.accelX          амплитуда accelX (должна быть >= accelThreshold, иначе не сработает)
 * @param {EventTarget} opts.target     куда диспатчить (window по умолчанию)
 */
async function simulateOscillation({
  cycles = 6,
  amplitudeDeg = 25,
  betaDeg = 0,
  stepMs = 60,
  accelX = 4,
  target = window,
} = {}) {
  // Один "разворот" у тебя ловится, когда прошли через центр и ушли на другую сторону.
  // Поэтому делаем паттерн: LEFT -> CENTER -> RIGHT -> CENTER -> LEFT ...
  let side = -1; // -1 = left, +1 = right

  // прогрев: чтобы стейт-машина вошла в LEFT_LOCK/RIGHT_LOCK
  target.dispatchEvent(makeDeviceOrientationEvent({ beta: betaDeg, gamma: side * amplitudeDeg }));
  target.dispatchEvent(makeDeviceMotionEvent({ ax: side * accelX }));

  await sleep(stepMs);

  for (let i = 0; i < cycles; i++) {
    // 1) в центр (чтобы твой код сбросил LEFT_LOCK/RIGHT_LOCK в CENTER)
    target.dispatchEvent(makeDeviceOrientationEvent({ beta: betaDeg, gamma: 0 }));
    target.dispatchEvent(makeDeviceMotionEvent({ ax: 0 }));
    await sleep(stepMs);

    // 2) на противоположную сторону (это и есть "разворот")
    side *= -1;

    // accelX ставим с нужным знаком — если у тебя фильтр по accelX включён,
    // он часто именно здесь отсекает события
    target.dispatchEvent(makeDeviceMotionEvent({ ax: side * accelX }));
    target.dispatchEvent(makeDeviceOrientationEvent({ beta: betaDeg, gamma: side * amplitudeDeg }));
    await sleep(stepMs);
  }

  // в конце вернёмся в центр
  target.dispatchEvent(makeDeviceOrientationEvent({ beta: betaDeg, gamma: 0 }));
  target.dispatchEvent(makeDeviceMotionEvent({ ax: 0 }));
}

console.log('[Simulator] Loaded simulateOscillation()');
(window as any)['simulateOscillation'] = simulateOscillation;
export default { simulateOscillation };
// Пример использования:
// simulateOscillation({ cycles: 8, amplitudeDeg: 30, accelX: 5, stepMs: 80 });
