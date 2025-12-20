export interface Message {
  t: string;
  role?: 'controller' | 'game';
  room?: string;
  ts?: number;
  x?: number;
  y?: number;
}

export interface StickMessage extends Message {
  x: number;
  y: number;
}

export interface MoveMessage extends Message {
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

