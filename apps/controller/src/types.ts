export interface HelloMessage {
  t: 'hello';
  role: 'controller' | 'game';
  room: string;
  v?: string;
}

export interface StickMessage {
  t: 'stick';
  x: number;
  y: number;
  ts: number;
}

export interface JumpMessage {
  t: 'jump';
  ts: number;
}

export interface GamepadButtonMessage {
  t: 'gamepadButton';
  button: number;
  pressed: boolean;
  value: number;
  ts: number;
}

export interface PingMessage {
  t: 'ping';
  ts: number;
}

export interface PongMessage {
  t: 'pong';
  ts: number;
  serverTs?: number;
}

export type Message =
  | HelloMessage
  | StickMessage
  | JumpMessage
  | GamepadButtonMessage
  | PingMessage
  | PongMessage;
