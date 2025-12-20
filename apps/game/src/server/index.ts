import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import cors from 'cors';
import path from 'path';
import { getHTTPSOptions } from './https.ts';
import type { Message, HelloMessage, Client } from './types.ts';

const app = express();
const PORT = process.env.PORT || 3001;
const isProd = process.env.NODE_ENV === 'production';

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

const httpsOptions = getHTTPSOptions();
const server = httpsOptions ? createHttpsServer(httpsOptions, app) : createServer(app);
const protocol = httpsOptions ? 'https' : 'http';
const wsProtocol = httpsOptions ? 'wss' : 'ws';

// Development: use Vite middleware so Express serves assets and Vite HMR on same port
async function setupDevMiddleware() {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'custom',
    root: process.cwd(),
  });
  app.use(vite.middlewares);
}

// Production: serve built files from dist and provide friendly routes
function setupProdStatic() {
  const distPath = path.resolve(process.cwd(), 'dist');
  app.use(express.static(distPath));

  app.get(['/game', '/game.html'], (_req, res) => {
    res.sendFile(path.join(distPath, 'game.html'));
  });
  app.get(['/controller', '/controller.html'], (_req, res) => {
    res.sendFile(path.join(distPath, 'controller.html'));
  });
}

if (!isProd) {
  setupDevMiddleware().catch((err) => console.error('[Dev] Vite middleware failed:', err));
} else {
  setupProdStatic();
}

console.log(`[Server] Running in ${isProd ? 'production' : 'development'} mode`);
const wss = new WebSocketServer({ server });

const clients = new Map<string, Client>();
const rooms = new Map<string, Set<string>>();

function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

function send(ws: WebSocket, msg: Message): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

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

wss.on('connection', (ws: WebSocket) => {
  const clientId = generateId();
  console.log(`[WS] Client ${clientId} connected`);

  let client: Client | null = null;

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString()) as Message;

      if (msg.t === 'hello') {
        const helloMsg = msg as HelloMessage;
        const { role, room } = helloMsg;

        client = { ws, role, room, id: clientId };
        clients.set(clientId, client);

        if (!rooms.has(room)) {
          rooms.set(room, new Set());
        }
        rooms.get(room)!.add(clientId);

        console.log(`[WS] ${role} ${clientId} joined room ${room}`);

        broadcastToRoom(room, { t: 'connected', role, room }, clientId);

        return;
      }

      if (!client) {
        send(ws, {
          t: 'error',
          code: 'NOT_REGISTERED',
          message: 'Send hello message first',
        });
        return;
      }

      if (msg.t === 'ping') {
        send(ws, { t: 'pong', ts: msg.ts, serverTs: Date.now() });
        return;
      }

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

      const roomClients = rooms.get(client.room);
      if (roomClients) {
        roomClients.delete(clientId);
        if (roomClients.size === 0) {
          rooms.delete(client.room);
          console.log(`[WS] Room ${client.room} deleted (empty)`);
        } else {
          broadcastToRoom(client.room, {
            t: 'disconnected',
            role: client.role,
            room: client.room,
          });
        }
      }

      clients.delete(clientId);
    }
  });

  ws.on('error', (err) => {
    console.error(`[WS] Client ${clientId} error:`, err);
  });
});

server.listen(PORT, () => {
  console.log(`[Server] HTTP server running on ${protocol}://localhost:${PORT}`);
  console.log(`[Server] WebSocket server running on ${wsProtocol}://localhost:${PORT}`);
});
