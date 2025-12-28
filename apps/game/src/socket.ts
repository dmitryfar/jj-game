import type { GamepadButtonMessage, Message, MoveMessage, StickMessage } from './types';

// Auto-detect ws:// or wss:// based on page protocol
const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
// const WS_HOST = import.meta.env.VITE_WS_HOST || window.location.hostname;
// const WS_PORT = import.meta.env.VITE_WS_PORT || '3001';
var WS_HOST = window.location.hostname;
if (window.location.hostname === 'localhost') {
  WS_HOST = 'localhost';
} else if (/\d{1,3}(\.\d{1,3}){3}/.test(window.location.hostname)) {
  WS_HOST = window.location.hostname;
} else {
  WS_HOST = import.meta.env.VITE_TUNNEL_SERVER_WS_HOST || window.location.hostname;
}
var WS_PORT = null;
if (window.location.hostname === 'localhost' || /\d{1,3}(\.\d{1,3}){3}/.test(window.location.hostname)) {
  WS_PORT = import.meta.env.VITE_WS_PORT || '3001';
} else {
  WS_PORT = import.meta.env.VITE_TUNNEL_SERVER_WS_PORT || window.location.port || '3001';
}
const WS_URL = /*import.meta.env.VITE_WS_URL ||*/ `${WS_PROTOCOL}//${WS_HOST}${WS_PORT? ':' + WS_PORT : ''}`;

export class GameSocket {
  private ws: WebSocket | null = null;
  private room: string;
  private onStick: (x: number, y: number) => void;
  private onJump: () => void;
  private onMove: (msg: MoveMessage) => void;
  private onGamepadButton: (msg: GamepadButtonMessage) => void;
  private onConnected: () => void;
  private onDisconnected: () => void;

  constructor(
    room: string,
    callbacks: {
      onStick: (x: number, y: number) => void;
      onJump: () => void;
      onMove: (msg: MoveMessage) => void;
      onGamepadButton: (msg: GamepadButtonMessage) => void;
      onConnected: () => void;
      onDisconnected: () => void;
    }
  ) {
    this.room = room;
    this.onStick = callbacks.onStick;
    this.onJump = callbacks.onJump;
    this.onMove = callbacks.onMove;
    this.onGamepadButton = callbacks.onGamepadButton;
    this.onConnected = callbacks.onConnected;
    this.onDisconnected = callbacks.onDisconnected;
  }

  connect() {
    this.ws = new WebSocket(WS_URL);

    this.ws.onopen = () => {
      console.log('[WS] Connected to server');
      const msg: Message = { t: 'hello', role: 'game', room: this.room };
      this.ws?.send(JSON.stringify(msg));
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as Message;
        console.log('[WS] Received message:', msg);
        switch (msg.t) {
          case 'stick':
            this.onStick((msg as StickMessage).x, (msg as StickMessage).y);
            break;
          case 'jump':
            this.onJump();
            break;
          case 'move':
            this.onMove((msg as MoveMessage));
            break;
          case 'gamepadButton':
            this.onGamepadButton(msg as GamepadButtonMessage);
            break;
          case 'connected':
            if (msg.role === 'controller') {
              console.log('[WS] Controller connected');
              this.onConnected();
            }
            break;
          case 'disconnected':
            if (msg.role === 'controller') {
              console.log('[WS] Controller disconnected');
              this.onDisconnected();
            }
            break;
        }
      } catch (err) {
        console.error('[WS] Failed to parse message:', err);
      }
    };

    this.ws.onclose = () => {
      console.log('[WS] Disconnected from server');
    };

    this.ws.onerror = (err) => {
      console.error('[WS] WebSocket error:', err);
    };
  }

  disconnect() {
    this.ws?.close();
  }
}
