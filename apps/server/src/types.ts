// Message Types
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

export interface PingMessage {
  t: 'ping';
  ts: number;
}

export interface PongMessage {
  t: 'pong';
  ts: number;
  serverTs?: number;
}

export interface ErrorMessage {
  t: 'error';
  code: string;
  message: string;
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
  | PingMessage
  | PongMessage
  | ErrorMessage
  | ConnectedMessage
  | DisconnectedMessage;

// Client Info
import type { WebSocket } from 'ws';

export interface Client {
  ws: WebSocket;
  role: 'controller' | 'game';
  room: string;
  id: string;
}
