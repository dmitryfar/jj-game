import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { Message, MoveMessage, GamepadButtonMessage } from './types';
import * as Emulation from './emulation';

Emulation; // ensure module is loaded

const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
var WS_HOST = window.location.hostname;
if (window.location.hostname === 'localhost') {
  WS_HOST = 'localhost';
} if (/\d{1,3}(\.\d{1,3}){3}/.test(window.location.hostname)) {
  WS_HOST = window.location.hostname;
} else {
  WS_HOST = import.meta.env.VITE_TUNNEL_SERVER_WS_HOST || window.location.hostname;
}
var WS_PORT = null;
if (window.location.hostname === 'localhost' || /\d{1,3}(\.\d{1,3}){3}/.test(window.location.hostname)) {
  WS_PORT = import.meta.env.VITE_WS_PORT || '3001';
} else {
  // WS_PORT = import.meta.env.VITE_TUNNEL_SERVER_WS_PORT || window.location.port || '3001';
}
// WS_PORT && (url.port = WS_PORT);
const WS_URL = /*import.meta.env.VITE_WS_URL ||*/ `${WS_PROTOCOL}//${WS_HOST}${WS_PORT? ':' + WS_PORT : ''}`;
const GAMMA_STORAGE_KEY = 'jj-controller-use-gamma';
const GESTURE_CONFIG_STORAGE_KEY = 'jj-controller-gesture-config';

const INTERVAL_TYPE = 'thresholded'; // 'thresholded' | 'simple';


const BUTTON_OPTIONS = [
  { label: 'A (0)', value: 0 },
  { label: 'B (1)', value: 1 },
  { label: 'X (2)', value: 2 },
  { label: 'Y (3)', value: 3 },
  { label: 'L1 (4)', value: 4 },
  { label: 'R1 (5)', value: 5 },
];

type GestureMode = 'pulse' | 'hold';

interface GestureMapping {
  buttonIndex: number;
  mode: GestureMode;
  pulseMs: number;
}

interface OscillationMapping extends GestureMapping {
  sequence: number[];
  tiltThreshold: number;
  hysteresis: number;
  accelThreshold: number;
  cooldownMs: number;
}

interface GestureConfig {
  jump: GestureMapping;
  oscillation: OscillationMapping;
}

const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  jump: { buttonIndex: 0, mode: 'pulse', pulseMs: 120 },
  oscillation: {
    buttonIndex: 1,
    mode: 'pulse',
    pulseMs: 140,
    sequence: [1],
    tiltThreshold: 13,
    hysteresis: 4,
    accelThreshold: 3,
    cooldownMs: 170,
  },
};

const loadGestureConfig = (): GestureConfig => {
  if (typeof window === 'undefined') {
    return DEFAULT_GESTURE_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(GESTURE_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        jump: { ...DEFAULT_GESTURE_CONFIG.jump, ...(parsed.jump ?? {}) },
        oscillation: { ...DEFAULT_GESTURE_CONFIG.oscillation, ...(parsed.oscillation ?? {}) },
      };
    }
  } catch (err) {
    console.warn('[Gesture] Failed to load config', err);
  }
  return DEFAULT_GESTURE_CONFIG;
};

const persistGestureConfig = (config: GestureConfig) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(GESTURE_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.warn('[Gesture] Failed to persist config', err);
  }
};

const parseSequenceInput = (value: string): number[] =>
  value
    .split(',')
    .map((segment) => Number.parseInt(segment.trim(), 10))
    .filter((num) => !Number.isNaN(num) && num >= 0);


interface SensorData {
  alpha: number;
  beta: number;
  gamma: number;
  ax: number;
  ay: number;
  az: number;
}

interface CalibrationData {
  beta: number;
  gamma: number;
}

export default function App() {
  const initialConfig = useMemo(() => loadGestureConfig(), []);
  const [room, setRoom] = useState('');
  const [connected, setConnected] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [sensorsEnabled, setSensorsEnabled] = useState(false);
  const [sensorData, setSensorData] = useState<SensorData>(
    initializeSensorData
  );
  // ref to always hold latest sensorData for callbacks (avoid stale closures)
  const sensorDataRef = useRef<SensorData>(sensorData);

  // keep ref in sync with state
  useEffect(() => {
    sensorDataRef.current = sensorData;
  }, [sensorData]);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [calibration, setCalibration] = useState<CalibrationData>({ beta: 0, gamma: 0 });
  const [useGamma, setUseGamma] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const lastJumpRef = useRef(0);
  const lastMoveRef = useRef(0);
  const sendCountRef = useRef(0);
  const [sensorStatus, setSensorStatus] = useState('Not started');
  const [gestureConfig, setGestureConfig] = useState<GestureConfig>(initialConfig);
  const [sequenceText, setSequenceText] = useState(initialConfig.oscillation.sequence.join(','));
  const [oscillationLabel, setOscillationLabel] = useState('idle');
  const stickRef = useRef({ x: 0, y: 0 });

  const releaseTimersRef = useRef(new Map<number, number>());
  const gestureConfigRef = useRef(gestureConfig);
  const oscillationStateRef = useRef({
    current: 'center' as 'center' | 'left' | 'right',
    lastSide: 0,
    centerSeen: false,
    lastEmit: 0,
  });
  const sequenceIndexRef = useRef(0);
  const accelXRef = useRef(0);

  function initializeSensorData(): SensorData {
    return { alpha: 0, beta: 0, gamma: 0, ax: 0, ay: 0, az: 0 };
  }

  useEffect(() => {
    gestureConfigRef.current = gestureConfig;
    setSequenceText(gestureConfig.oscillation.sequence.join(','));
    sequenceIndexRef.current = 0;
  }, [gestureConfig]);

  useEffect(() => () => releaseTimersRef.current.forEach((timer) => window.clearTimeout(timer)), []);

  const updateGestureConfig = useCallback((updater: (prev: GestureConfig) => GestureConfig) => {
    setGestureConfig((prev) => {
      const next = updater(prev);
      persistGestureConfig(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    setRoom(urlRoom ? urlRoom.toUpperCase() : generateRoom());
  }, []);

  function generateRoom(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  useEffect(() => {
    if (!room) return;

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[WS] Connected');
      const msg: Message = { t: 'hello', role: 'controller', room };
      ws.send(JSON.stringify(msg));
      setConnected(true);
    };

    ws.onclose = () => {
      console.log('[WS] Disconnected');
      setConnected(false);
    };

    ws.onerror = (err) => {
      console.error('[WS] Error:', err);
    };

    return () => {
      ws.close();
    };
  }, [room]);

  const sendGamepadButton = useCallback(
    (buttonIndex: number, pressed: boolean, value = pressed ? 1 : 0) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const msg: GamepadButtonMessage = {
        t: 'gamepadButton',
        button: buttonIndex,
        pressed,
        value,
        ts: Date.now(),
      };
      wsRef.current.send(JSON.stringify(msg));
    },
    []
  );

  const clearReleaseTimer = useCallback((buttonIndex: number) => {
    const existing = releaseTimersRef.current.get(buttonIndex);
    if (existing) {
      window.clearTimeout(existing);
      releaseTimersRef.current.delete(buttonIndex);
    }
  }, []);

  const emitButtonPress = useCallback(
    (buttonIndex: number, mapping: GestureMapping) => {
      clearReleaseTimer(buttonIndex);
      sendGamepadButton(buttonIndex, true);
      const duration = Math.max(30, mapping.pulseMs);
      const timer = window.setTimeout(() => {
        sendGamepadButton(buttonIndex, false);
        releaseTimersRef.current.delete(buttonIndex);
      }, duration);
      releaseTimersRef.current.set(buttonIndex, timer);
    },
    [clearReleaseTimer, sendGamepadButton]
  );

    const handleJumpGesture = useCallback(() => {
    const mapping = gestureConfigRef.current.jump;
    emitButtonPress(mapping.buttonIndex, mapping);
    setOscillationLabel(`Jump → ${mapping.buttonIndex}`);
  }, [emitButtonPress]);

  const emitOscillationGesture = useCallback(() => {
    const config = gestureConfigRef.current.oscillation;
    const sequence = config.sequence.length ? config.sequence : [config.buttonIndex];
    const idx = sequenceIndexRef.current % sequence.length;
    const buttonIndex = sequence[idx];
    sequenceIndexRef.current = (idx + 1) % sequence.length;
    emitButtonPress(buttonIndex, config);
    setOscillationLabel(`osc ${buttonIndex}`);
  }, [emitButtonPress]);

  const detectOscillation = useCallback(
    (gamma: number) => {
      if (!sensorsEnabled) return;
      if (typeof window === 'undefined') return;

      const portrait = window.innerHeight >= window.innerWidth;
      if (!portrait) {
        oscillationStateRef.current.centerSeen = false;
        oscillationStateRef.current.current = 'center';
        setOscillationLabel('landscape');
        return;
      }

      const config = gestureConfigRef.current.oscillation;
      const threshold = config.tiltThreshold;
      const centerLimit = Math.max(0, threshold - config.hysteresis);
      let nextState: 'center' | 'left' | 'right' = 'center';

      if (gamma > threshold) {
        nextState = 'right';
      } else if (gamma < -threshold) {
        nextState = 'left';
      } else if (Math.abs(gamma) < centerLimit) {
        nextState = 'center';
      } else {
        nextState = oscillationStateRef.current.current;
      }

      const state = oscillationStateRef.current;
      if (nextState === 'center') {
        state.centerSeen = true;
        state.current = 'center';
        return;
      }

      const sideValue = nextState === 'right' ? 1 : -1;
      const now = Date.now();
      const accelX = accelXRef.current;
      const canEmit =
        state.centerSeen &&
        state.lastSide === -sideValue &&
        now - state.lastEmit > config.cooldownMs &&
        Math.abs(accelX) >= config.accelThreshold;

      if (canEmit) {
        state.lastEmit = now;
        state.centerSeen = false;
        emitOscillationGesture();
      }

      state.current = nextState;
      state.lastSide = sideValue;
    },
    [emitOscillationGesture, sensorsEnabled]
  );

  const sendJump = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msg: Message = { t: 'jump', ts: Date.now() };
    wsRef.current.send(JSON.stringify(msg));
    handleJumpGesture();
  }, [handleJumpGesture]);

  const sendMove = useCallback(
    (payload: {
      x: number;
      y: number;
      dx: number;
      dy: number;
      impulse: number;
      beta: number;
      gamma: number;
    }) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

      const msg: MoveMessage = {
        t: 'move',
        type: 'stickImpulse',
        x: payload.x,
        y: payload.y,
        dx: payload.dx,
        dy: payload.dy,
        impulse: payload.impulse,
        beta: payload.beta,
        gamma: payload.gamma,
        useGamma,
        ts: Date.now(),
      };
      wsRef.current.send(JSON.stringify(msg));
    },
    [useGamma]
  );

  const handleOrientation = useCallback(
    (event: DeviceOrientationEvent) => {
      // TODO: display orientation status to user
      const alpha = event.alpha || 0;
      const beta = event.beta || 0;
      const gamma = event.gamma || 0;
      setSensorData((prev) => ({
        ...prev,
        alpha,
        beta,
        gamma,
      }));
      setSensorStatus('Orientation OK');
      detectOscillation(gamma);
    },
    [detectOscillation]
  );

  const handleMotion = useCallback((event: DeviceMotionEvent) => {
    const acc = event.acceleration ?? event.accelerationIncludingGravity;

    if (acc) {
      const ax = acc.x || 0;
      const ay = acc.y || 0;
      const az = acc.z || 0;
      accelXRef.current = ax;

      setSensorData((prev) => ({ ...prev, ax, ay, az }));

      const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
      if (magnitude > 15 && Date.now() - lastJumpRef.current > 500) {
        sendJump();
        lastJumpRef.current = Date.now();
      }
      
    }
    setSensorStatus('Motion OK');
  }, [sendJump]);

  const enableSensors = useCallback(() => {
    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);
    setSensorsEnabled(true);
    setSensorStatus('Listeners added');
  }, [handleOrientation, handleMotion]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(GAMMA_STORAGE_KEY);
      if (stored !== null) {
        setUseGamma(stored === '1');
      }
    } catch (err) {
      console.warn('[Gamma] Failed to read preference', err);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(GAMMA_STORAGE_KEY, useGamma ? '1' : '0');
    } catch (err) {
      console.warn('[Gamma] Failed to persist preference', err);
    }
  }, [useGamma]);

  const requestPermissions = async () => {
    setSensorStatus('Requesting permissions...');
    try {
      if (typeof DeviceMotionEvent === 'undefined') {
        alert('DeviceMotionEvent not supported in this browser');
        setSensorStatus('Not supported');
        return;
      }

      if ('requestPermission' in DeviceMotionEvent) {
        const motionPermission = await (DeviceMotionEvent as any).requestPermission();

        if (motionPermission === 'granted') {
          if ('requestPermission' in DeviceOrientationEvent) {
            const orientationPermission = await (DeviceOrientationEvent as any).requestPermission();
            console.log('[Sensors] Orientation permission:', orientationPermission);
          }
          setPermissionGranted(true);
          setSensorStatus('Permission granted');
          enableSensors();
        } else {
          alert('Permission denied. Please allow motion & orientation access in Settings.');
          setSensorStatus('Permission denied');
        }
      } else {
        setPermissionGranted(true);
        setSensorStatus('No permission needed');
        enableSensors();
      }
    } catch (err) {
      console.error('[Sensors] Permission error:', err);
      setSensorStatus('Error: ' + (err as Error).message);
      alert('Failed to request permissions. Make sure you are on HTTPS.');
    }
  };

  useEffect(() => {
    return () => {
      if (sensorsEnabled) {
        window.removeEventListener('deviceorientation', handleOrientation);
        window.removeEventListener('devicemotion', handleMotion);
      }
    };
  }, [sensorsEnabled, handleOrientation, handleMotion]);

  const calibrate = useCallback(() => {
    setCalibration({ beta: sensorData.beta, gamma: sensorData.gamma });
  }, [sensorData]);

  useEffect(() => {
    if (!sensorsEnabled) return;

    const DEADZONE = 5;
    const MAX_TILT = 30;

    const beta = sensorData.beta - calibration.beta;
    const gamma = sensorData.gamma - calibration.gamma;

    const betaFiltered = Math.abs(beta) < DEADZONE ? 0 : beta;
    const gammaFiltered = Math.abs(gamma) < DEADZONE ? 0 : gamma;

    // NOTE: screen orientation not handled yet, but uncomment below to change mapping
    // use gamma for x (left/right), beta for y (forward/back)
    // or vice versa based on user preference
    const x = Math.max(-1, Math.min(1, betaFiltered / MAX_TILT));
    const y = useGamma ? Math.max(-1, Math.min(1, gammaFiltered / MAX_TILT)) : 0;
    // const x = Math.max(-1, Math.min(1, gammaFiltered / MAX_TILT));
    // const y = Math.max(-1, Math.min(1, betaFiltered / MAX_TILT));

    setStick({ x, y });
  }, [sensorData, calibration, sensorsEnabled]);

  useEffect(() => {
    if (!sensorsEnabled) return;
    if (window.innerHeight < window.innerWidth) {
      return;
    }

    const now = Date.now();
    const dx = stick.x - stickRef.current.x;
    const dy = stick.y - stickRef.current.y;
    const changed = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01;
    if (!changed) return;
    if (now - lastMoveRef.current < 80) return;

    sendMove({
      x: stick.x,
      y: stick.y,
      dx,
      dy,
      impulse: Math.max(Math.abs(stick.x), Math.abs(stick.y)),
      beta: sensorData.beta,
      gamma: sensorData.gamma,
    });

    stickRef.current = { x: stick.x, y: stick.y };
    lastMoveRef.current = now;
  }, [sensorsEnabled, sendMove, stick.x, stick.y, sensorData.beta, sensorData.gamma]);

  const lastSentRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!connected || !sensorsEnabled) return;

    
    var interval : NodeJS.Timeout;
    (INTERVAL_TYPE == 'simple')
      ? (interval = setInterval(() => {
        const msg: Message = { t: 'stick', x: stick.x, y: stick.y, ts: Date.now() };
        wsRef.current?.send(JSON.stringify(msg));
        sendCountRef.current++;
      }, 33))
      :
      (interval = setInterval(() => {
        const s = stickRef.current;

        // deadzone + порог
        const dz = 0.05;
        const x = Math.abs(s.x) < dz ? 0 : s.x;
        const y = Math.abs(s.y) < dz ? 0 : s.y;

        const last = lastSentRef.current;
        const eps = 0.01; // минимальное изменение, чтобы слать

        if (Math.abs(x - last.x) < eps && Math.abs(y - last.y) < eps) return;

        lastSentRef.current = { x, y };
        
        // const msg: Message = { t: 'stick', x: stick.x, y: stick.y, ts: Date.now() };
        const msg: Message = { t: "stick", x, y, ts: Date.now() };
        wsRef.current?.send(JSON.stringify(msg));
        sendCountRef.current++;
      }, 33));
    

    return () => clearInterval(interval);
  }, [connected, sensorsEnabled, stick]);

  const handleJumpButtonClick = useCallback(() => {
    sendJump();
  }, [sendJump]);

  const handleSequenceBlur = () => {
    const parsed = parseSequenceInput(sequenceText);
    const nextSequence = parsed.length ? parsed : DEFAULT_GESTURE_CONFIG.oscillation.sequence;
    updateGestureConfig((prev) => ({
      ...prev,
      oscillation: { ...prev.oscillation, sequence: nextSequence },
    }));
  };


  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', padding: '20px' }}>
      <h1 style={{ fontSize: '24px', marginBottom: '20px' }}>Phone Controller</h1>

      <div style={{ marginBottom: '20px' }}>
        <strong>Room:</strong> {room}
      </div>

      <div style={{ marginBottom: '20px' }}>
        <strong>Status:</strong> {connected ? '🟢 Connected' : '🔴 Disconnected'}
      </div>

      {!permissionGranted && (
        <button
          onClick={requestPermissions}
          style={{ background: '#007bff', color: '#fff', marginBottom: '10px' }}
        >
          Enable Sensors
        </button>
      )}

      {permissionGranted && (
        <>
          <button
            onClick={calibrate}
            style={{ background: '#28a745', color: '#fff', marginBottom: '10px' }}
          >
            Calibrate
          </button>

          <button
            onClick={() => setUseGamma((prev) => !prev)}
            style={{
              background: useGamma ? '#17a2b8' : '#6c757d',
              color: '#fff',
              marginBottom: '10px',
            }}
          >
            {useGamma ? 'Disable forward/back tilt (gamma)' : 'Enable forward/back tilt (gamma)'}
          </button>
          <button
            onClick={handleJumpButtonClick}
            disabled={!connected}
            style={{
              background: '#ffc107',
              color: '#000',
              fontSize: '32px',
              padding: '40px',
              marginBottom: '20px',
            }}
          >
            JUMP
          </button>
          </>
      )}
      <div
        style={{
          border: '1px solid #ccc',
          borderRadius: '6px',
          padding: '12px',
          marginBottom: '20px',
          background: '#f9f9f9',
        }}
      >
        <h3 style={{ margin: '0 0 10px 0' }}>Gesture Settings</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <label>
              Jump button
              <br />
              <select
                value={gestureConfig.jump.buttonIndex}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    jump: { ...prev.jump, buttonIndex: Number(event.target.value) },
                  }))
                }
              >
                {BUTTON_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <label>
              Jump mode
              <br />
              <select
                value={gestureConfig.jump.mode}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    jump: { ...prev.jump, mode: event.target.value as GestureMode },
                  }))
                }
              >
                <option value="pulse">Pulse</option>
                <option value="hold">Hold</option>
              </select>
            </label>
          </div>

          <div>
            <label>
              Jump pulse (ms)
              <br />
              <input
                type="number"
                value={gestureConfig.jump.pulseMs}
                min={30}
                step={10}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    jump: { ...prev.jump, pulseMs: Number(event.target.value) },
                  }))
                }
              />
            </label>
          </div>

          <div>
            <label>
              Oscillation sequence
              <br />
              <input
                type="text"
                value={sequenceText}
                onChange={(event) => setSequenceText(event.target.value)}
                onBlur={handleSequenceBlur}
                style={{ width: '120px' }}
              />
              <small>comma separated indexes</small>
            </label>
          </div>

          <div>
            <label>
              Oscillation mode
              <br />
              <select
                value={gestureConfig.oscillation.mode}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    oscillation: { ...prev.oscillation, mode: event.target.value as GestureMode },
                  }))
                }
              >
                <option value="pulse">Pulse</option>
                <option value="hold">Hold</option>
              </select>
            </label>
          </div>

          <div>
            <label>
              Oscillation pulse (ms)
              <br />
              <input
                type="number"
                value={gestureConfig.oscillation.pulseMs}
                min={30}
                step={10}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    oscillation: { ...prev.oscillation, pulseMs: Number(event.target.value) },
                  }))
                }
              />
            </label>
          </div>

          <div>
            <label>
              Tilt threshold
              <br />
              <input
                type="number"
                value={gestureConfig.oscillation.tiltThreshold}
                min={5}
                max={30}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    oscillation: { ...prev.oscillation, tiltThreshold: Number(event.target.value) },
                  }))
                }
              />
            </label>
          </div>

          <div>
            <label>
              Cooldown (ms)
              <br />
              <input
                type="number"
                value={gestureConfig.oscillation.cooldownMs}
                min={80}
                step={10}
                onChange={(event) =>
                  updateGestureConfig((prev) => ({
                    ...prev,
                    oscillation: { ...prev.oscillation, cooldownMs: Number(event.target.value) },
                  }))
                }
              />
            </label>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', fontSize: '14px', fontFamily: 'monospace' }}>
        <h3>Debug Info</h3>
        <div style={{ color: sensorsEnabled ? '#0f0' : '#f00' }}>
          Sensor Status: {sensorStatus}
        </div>
        <div>Sensors Enabled: {sensorsEnabled ? 'YES' : 'NO'}</div>
        <div>Permission: {permissionGranted ? 'Granted' : 'Not granted'}</div>
        <div>Oscillation: {oscillationLabel}</div>

        <div>HTTPS: {window.location.protocol === 'https:' ? 'YES ✅' : 'NO ❌ (required!)'}</div>
        <hr />
        <div>Stick X: {stick.x.toFixed(2)}</div>
        <div>Stick Y: {stick.y.toFixed(2)}</div>
        <div>Beta: {sensorData.beta.toFixed(1)}°</div>
        <div>Gamma: {sensorData.gamma.toFixed(1)}°</div>
        <div>Alpha: {sensorData.alpha.toFixed(1)}°</div>
        <div>Accel X: {sensorData.ax.toFixed(2)}</div>
        <div>Accel Y: {sensorData.ay.toFixed(2)}</div>
        <div>Accel Z: {sensorData.az.toFixed(2)}</div>
        <div>Messages sent: {sendCountRef.current}</div>
      </div>
    </div>
  );
}
