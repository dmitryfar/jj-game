import { useState, useEffect, useCallback, useRef } from 'react';
import type { Message } from './types';

// Auto-detect ws:// or wss:// based on page protocol
const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const WS_HOST = import.meta.env.VITE_WS_HOST || window.location.hostname;
const WS_PORT = import.meta.env.VITE_WS_PORT || '3001';
const WS_URL = import.meta.env.VITE_WS_URL || `${WS_PROTOCOL}//${WS_HOST}:${WS_PORT}`;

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
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [calibration, setCalibration] = useState<CalibrationData>({ beta: 0, gamma: 0 });

  const wsRef = useRef<WebSocket | null>(null);
  const lastJumpRef = useRef(0);
  const sendCountRef = useRef(0);
  const [sensorStatus, setSensorStatus] = useState('Not started');

  // Get room from URL or generate
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) {
      setRoom(urlRoom.toUpperCase());
    } else {
      setRoom(Math.random().toString(36).substring(2, 8).toUpperCase());
    }
  }, []);

  // WebSocket connection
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

  // Send jump
  const sendJump = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msg: Message = { t: 'jump', ts: Date.now() };
    wsRef.current.send(JSON.stringify(msg));
  }, []);

  const sendGamepadButton = useCallback((button = 1, pressed = true) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msg: Message = { t: 'gamepadButton', button, pressed, value: pressed ? 1 : 0, ts: Date.now() } as any;
    wsRef.current.send(JSON.stringify(msg));
  }, []);

  // Handle device orientation
  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    console.log('[Sensors] Orientation:', event.alpha, event.beta, event.gamma);
    setSensorData((prev) => ({
      ...prev,
      alpha: event.alpha || 0,
      beta: event.beta || 0,
      gamma: event.gamma || 0,
    }));
    setSensorStatus('Orientation OK');
  }, []);

  // Handle device motion
  const handleMotion = useCallback((event: DeviceMotionEvent) => {
    const acc = event.acceleration;
    if (acc) {
      const ax = acc.x || 0;
      const ay = acc.y || 0;
      const az = acc.z || 0;

      setSensorData((prev) => ({ ...prev, ax, ay, az }));

      // Jump detection (acceleration spike)
      const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
      if (magnitude > 15 && Date.now() - lastJumpRef.current > 500) {
        sendJump();
        lastJumpRef.current = Date.now();
      }
    }
    setSensorStatus('Motion OK');
  }, []);

  // Enable sensors
  const enableSensors = useCallback(() => {
    console.log('[Sensors] Adding event listeners...');
    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);
    setSensorsEnabled(true);
    setSensorStatus('Listeners added');
    
    // Test if events are firing
    setTimeout(() => {
      console.log('[Sensors] Waiting for sensor data...');
    }, 1000);
  }, [handleOrientation, handleMotion]);

  // Request sensor permissions
  const requestPermissions = async () => {
    setSensorStatus('Requesting permissions...');
    try {
      // Check if DeviceMotionEvent exists
      if (typeof DeviceMotionEvent === 'undefined') {
        alert('DeviceMotionEvent not supported in this browser');
        setSensorStatus('Not supported');
        return;
      }

      // iOS 13+ requires permission
      if ('requestPermission' in DeviceMotionEvent) {
        console.log('[Sensors] iOS detected, requesting permission...');
        const motionPermission = await (DeviceMotionEvent as any).requestPermission();
        console.log('[Sensors] Motion permission:', motionPermission);

        if (motionPermission === 'granted') {
          // Also request orientation permission if available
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
        // Android or desktop - no permission needed
        console.log('[Sensors] No permission required (Android/Desktop)');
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

  // Cleanup sensors on unmount
  useEffect(() => {
    return () => {
      if (sensorsEnabled) {
        window.removeEventListener('deviceorientation', handleOrientation);
        window.removeEventListener('devicemotion', handleMotion);
      }
    };
  }, [sensorsEnabled, handleOrientation, handleMotion]);

  // Calibrate (set zero position)
  const calibrate = useCallback(() => {
    setCalibration({ beta: sensorData.beta, gamma: sensorData.gamma });
  }, [sensorData]);

  // Calculate stick values
  useEffect(() => {
    if (!sensorsEnabled) return;

    const DEADZONE = 5; // degrees
    const MAX_TILT = 30; // degrees

    // Apply calibration
    const beta = sensorData.beta - calibration.beta;
    const gamma = sensorData.gamma - calibration.gamma;

    // Apply deadzone
    const betaFiltered = Math.abs(beta) < DEADZONE ? 0 : beta;
    const gammaFiltered = Math.abs(gamma) < DEADZONE ? 0 : gamma;

    // Normalize to [-1, 1]
    const x = Math.max(-1, Math.min(1, gammaFiltered / MAX_TILT));
    const y = Math.max(-1, Math.min(1, betaFiltered / MAX_TILT));

    setStick({ x, y });
  }, [sensorData, calibration, sensorsEnabled]);

  // Send stick data via WebSocket
  useEffect(() => {
    if (!connected || !sensorsEnabled) return;

    const interval = setInterval(() => {
      const msg: Message = { t: 'stick', x: stick.x, y: stick.y, ts: Date.now() };
      wsRef.current?.send(JSON.stringify(msg));
      sendCountRef.current++;
    }, 33); // ~30 Hz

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
