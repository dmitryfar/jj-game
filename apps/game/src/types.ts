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
export interface MoveMessage {
  t: 'move';
  type: 'stickImpulse';
  x: number;
  y: number;
  dx: number;
  dy: number;
  impulse: number;
  beta: number;
  gamma: number;
  useGamma: boolean;
  ts: number;
}

export interface ConnectedMessage {
  t: 'connected';
  role: 'controller' | 'game';
  room: string;
}

export interface DisconnectedMessage {
  t: 'disconnected';
  role: 'controller' | 'game';
  room: string;
}

export type Message =
  | HelloMessage
  | StickMessage
  | JumpMessage
  | GamepadButtonMessage
  | MoveMessage
  | ConnectedMessage
  | DisconnectedMessage;
