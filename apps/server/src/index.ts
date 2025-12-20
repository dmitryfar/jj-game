import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import cors from 'cors';
import { getHTTPSOptions } from './https.js';
import type { Message, HelloMessage, Client } from './types.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', rooms: rooms.size, clients: clients.size });
});

// HTTP/HTTPS Server
const httpsOptions = getHTTPSOptions();
const server = httpsOptions ? createHttpsServer(httpsOptions, app) : createServer(app);
const protocol = httpsOptions ? 'https' : 'http';
const wsProtocol = httpsOptions ? 'wss' : 'ws';

// WebSocket Server
const wss = new WebSocketServer({ server });

// State
const clients = new Map<string, Client>();
const rooms = new Map<string, Set<string>>(); // room -> Set<clientId>

// Utility: Generate unique client ID
function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

// Utility: Send message to client
function send(ws: WebSocket, msg: Message): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

// Utility: Broadcast message to room (except sender)
function broadcastToRoom(roomId: string, msg: Message, senderId?: string): void {
  const clientIds = rooms.get(roomId);
  if (!clientIds) return;

  for (const id of clientIds) {
    if (id === senderId) continue;
    const client = clients.get(id);
    if (client) {
      send(client.ws, msg);
    }
  }
}

// Handle WebSocket connections
wss.on('connection', (ws: WebSocket) => {
  const clientId = generateId();
  console.log(`[WS] Client ${clientId} connected`);

  let client: Client | null = null;

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString()) as Message;

      // Handle HELLO message
      if (msg.t === 'hello') {
        const helloMsg = msg as HelloMessage;
        const { role, room } = helloMsg;

        // Create client record
        client = { ws, role, room, id: clientId };
        clients.set(clientId, client);

        // Add to room
        if (!rooms.has(room)) {
          rooms.set(room, new Set());
        }
        rooms.get(room)!.add(clientId);

        console.log(`[WS] ${role} ${clientId} joined room ${room}`);

        // Notify other clients in room
        broadcastToRoom(room, { t: 'connected', role, room }, clientId);

        return;
      }

      // Validate client is registered
      if (!client) {
        send(ws, {
          t: 'error',
          code: 'NOT_REGISTERED',
          message: 'Send hello message first',
        });
        return;
      }

      // Handle PING
      if (msg.t === 'ping') {
        send(ws, { t: 'pong', ts: msg.ts, serverTs: Date.now() });
        return;
      }

      // Forward all other messages to room
      broadcastToRoom(client.room, msg, clientId);
    } catch (err) {
      console.error('[WS] Error parsing message:', err);
      send(ws, {
        t: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Failed to parse message',
      });
    }
  });

  ws.on('close', () => {
    if (client) {
      console.log(`[WS] ${client.role} ${clientId} disconnected from room ${client.room}`);

      // Remove from room
      const roomClients = rooms.get(client.room);
      if (roomClients) {
        roomClients.delete(clientId);
        if (roomClients.size === 0) {
          rooms.delete(client.room);
          console.log(`[WS] Room ${client.room} deleted (empty)`);
        } else {
          // Notify remaining clients
          broadcastToRoom(client.room, {
            t: 'disconnected',
            role: client.role,
            room: client.room,
          });
        }
      }

      // Remove client
      clients.delete(clientId);
    }
  });

  ws.on('error', (err) => {
    console.error(`[WS] Client ${clientId} error:`, err);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`[Server] HTTP server running on ${protocol}://localhost:${PORT}`);
  console.log(`[Server] WebSocket server running on ${wsProtocol}://localhost:${PORT}`);
});
