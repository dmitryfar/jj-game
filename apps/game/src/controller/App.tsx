import { useState, useEffect, useCallback, useRef } from 'react';
import type { Message, MoveMessage } from './types';

const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
var WS_HOST = window.location.hostname;
if (window.location.hostname === 'localhost') {
  WS_HOST = 'localhost';
} else {
  WS_HOST = import.meta.env.VITE_TUNNEL_SERVER_WS_HOST || window.location.hostname;
}
var WS_PORT = '3001';
if (window.location.hostname === 'localhost') {
  WS_PORT = import.meta.env.VITE_WS_PORT || '3001';
} else {
  // WS_PORT = import.meta.env.VITE_TUNNEL_SERVER_WS_PORT || window.location.port || '3001';
}
const WS_URL = import.meta.env.VITE_WS_URL || `${WS_PROTOCOL}//${WS_HOST}:${WS_PORT}`;
const GAMMA_STORAGE_KEY = 'jj-controller-use-gamma';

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
  const [room, setRoom] = useState('');
  const [connected, setConnected] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [sensorsEnabled, setSensorsEnabled] = useState(false);
  const [sensorData, setSensorData] = useState<SensorData>({
    alpha: 0,
    beta: 0,
    gamma: 0,
    ax: 0,
    ay: 0,
    az: 0,
  });
  // ref to always hold latest sensorData for callbacks (avoid stale closures)
  const sensorDataRef = useRef<SensorData>(sensorData);

  // keep ref in sync with state
  useEffect(() => {
    sensorDataRef.current = sensorData;
  }, [sensorData]);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [calibration, setCalibration] = useState<CalibrationData>({ beta: 0, gamma: 0 });
  const [useGamma, setUseGamma] = useState(true);
  const [lastImpulse, setLastImpulse] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const lastJumpRef = useRef(0);
  const lastMoveRef = useRef(0);
  const sendCountRef = useRef(0);
  const [sensorStatus, setSensorStatus] = useState('Not started');
  const stickRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) {
      setRoom(urlRoom.toUpperCase());
    } else {
      setRoom(Math.random().toString(36).substring(2, 8).toUpperCase());
    }
  }, []);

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

  const sendGamepadButton = useCallback((button = 1, pressed = true) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msg: Message = { t: 'gamepadButton', button, pressed, value: pressed ? 1 : 0, ts: Date.now() } as any;
    wsRef.current.send(JSON.stringify(msg));
  }, []);

  const sendJump = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msg: Message = { t: 'jump', ts: Date.now() };
    wsRef.current.send(JSON.stringify(msg));
  }, []);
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
      setLastImpulse(payload.impulse);
    },
    [useGamma]
  );

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    const newSensorData: SensorData = {
      beta: event.beta || 0,
      gamma: event.gamma || 0,
      alpha: event.alpha || 0,
      ax: 0,
      ay: 0,
      az: 0,
    } as SensorData;

    const BETA_DEADZONE = 2.0; // degrees — adjust to taste
    if (typeof newSensorData?.beta === 'number') {
      const delta = Math.abs(newSensorData.beta - sensorDataRef.current.beta);
      if (delta < BETA_DEADZONE) return; // ignore tiny changes
    }

    setSensorData((prev) => ({
      ...prev,
      alpha: event.alpha || 0,
      beta: event.beta || 0,
      gamma: event.gamma || 0,
    }));
    setSensorStatus('Orientation OK');
  }, []);

  const handleMotion = useCallback((event: DeviceMotionEvent) => {
    const acc = event.acceleration;
    if (acc) {
      const ax = acc.x || 0;
      const ay = acc.y || 0;
      const az = acc.z || 0;

      setSensorData((prev) => ({ ...prev, ax, ay, az }));

      const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
      if (magnitude > 15 && Date.now() - lastJumpRef.current > 500) {
        sendJump();
        lastJumpRef.current = Date.now();
      }
      
    }
    setSensorStatus('Motion OK');
  }, []);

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

    const x = Math.max(-1, Math.min(1, betaFiltered / MAX_TILT));
    const y = useGamma ? Math.max(-1, Math.min(1, gammaFiltered / MAX_TILT)) : 0;

    const prevStick = stickRef.current;
    const dx = x - prevStick.x;
    const dy = y - prevStick.y;
    stickRef.current = { x, y };
    setStick({ x, y });

    const now = Date.now();
    const delta = Math.max(Math.abs(dx), Math.abs(dy));
    if (delta > 0.045 && (!lastMoveRef.current || now - lastMoveRef.current > 60)) {
      lastMoveRef.current = now;
      const impulse = Math.sqrt(dx * dx + dy * dy);
      sendMove({ x, y, dx, dy, impulse, beta: sensorData.beta, gamma: sensorData.gamma });
    }
  }, [sensorData, calibration, sensorsEnabled, useGamma, sendMove]);

  useEffect(() => {
    if (!connected || !sensorsEnabled) return;

    const interval = setInterval(() => {
      const msg: Message = { t: 'stick', x: stick.x, y: stick.y, ts: Date.now() };
      wsRef.current?.send(JSON.stringify(msg));
      sendCountRef.current++;
    }, 33);

    return () => clearInterval(interval);
  }, [connected, sensorsEnabled, stick]);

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
            onClick={sendJump}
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
          <div style={{ marginBottom: '20px' }}>
            <button
              onClick={() => sendGamepadButton(1, true)}
              disabled={!connected}
              style={{ marginRight: '8px' }}
            >
              Send Button 1 (down)
            </button>
            <button
              onClick={() => sendGamepadButton(1, false)}
              disabled={!connected}
            >
              Send Button 1 (up)
            </button>
          </div>
        </>
      )}

      <div style={{ flex: 1, overflow: 'auto', fontSize: '14px', fontFamily: 'monospace' }}>
        <h3>Debug Info</h3>
        <div style={{ color: sensorsEnabled ? '#0f0' : '#f00' }}>
          Sensor Status: {sensorStatus}
        </div>
        <div>Sensors Enabled: {sensorsEnabled ? 'YES' : 'NO'}</div>
        <div>Permission: {permissionGranted ? 'Granted' : 'Not granted'}</div>
        <div>HTTPS: {window.location.protocol === 'https:' ? 'YES ✅' : 'NO ❌ (required!)'}</div>
        <hr />
        <div>Stick X (beta tilt → left/right): {stick.x.toFixed(2)}</div>
        <div>
          Stick Y (gamma tilt → forward/back){useGamma ? ' enabled' : ' disabled'}: {stick.y.toFixed(2)}
        </div>
        <div>Last impulse strength: {lastImpulse.toFixed(3)}</div>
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
