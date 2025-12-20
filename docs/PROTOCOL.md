# WebSocket Protocol Specification

**Version:** 1.0  
**Last Updated:** 2025-12-18

---

## Overview

This document defines the WebSocket message protocol for communication between the phone controller, game client, and server.

All messages are JSON-encoded strings with a type field `t` for routing.

---

## Connection Flow

```
┌──────────┐         ┌────────┐         ┌──────┐
│Controller│         │ Server │         │ Game │
└─────┬────┘         └───┬────┘         └───┬──┘
      │   WS Connect     │                  │
      │─────────────────>│                  │
      │   hello          │                  │
      │─────────────────>│                  │
      │                  │   WS Connect     │
      │                  │<─────────────────│
      │                  │   hello          │
      │                  │<─────────────────│
      │                  │                  │
      │   stick/jump     │                  │
      │─────────────────>│                  │
      │                  │   stick/jump     │
      │                  │─────────────────>│
      │                  │                  │
```

---

## Message Types

### 1. Hello Message
**Direction:** Controller → Server, Game → Server  
**Purpose:** Identify client role and join room

```typescript
interface HelloMessage {
  t: "hello";
  role: "controller" | "game";
  room: string;        // Room code (e.g., "ABC123")
  v?: string;          // Protocol version (optional)
}
```

**Example:**
```json
{
  "t": "hello",
  "role": "controller",
  "room": "ABC123",
  "v": "1.0"
}
```

**Server Response:** Stores client in room, broadcasts to other clients in same room.

---

### 2. Stick Message
**Direction:** Controller → Server → Game  
**Purpose:** Transmit joystick/tilt position

```typescript
interface StickMessage {
  t: "stick";
  x: number;           // Horizontal axis [-1.0, 1.0]
  y: number;           // Vertical axis [-1.0, 1.0] (optional, can be 0)
  ts: number;          // Timestamp (Date.now())
}
```

**Example:**
```json
{
  "t": "stick",
  "x": 0.45,
  "y": 0.0,
  "ts": 1703174400000
}
```

**Constraints:**
- `x` and `y` must be in range `[-1.0, 1.0]`
- `ts` is milliseconds since Unix epoch
- Send rate: ~30-60 Hz (throttled)

---

### 3. Jump Message
**Direction:** Controller → Server → Game  
**Purpose:** Trigger jump action

```typescript
interface JumpMessage {
  t: "jump";
  ts: number;          // Timestamp (Date.now())
}
```

**Example:**
```json
{
  "t": "jump",
  "ts": 1703174400500
}
```

**Note:** Server forwards immediately; game should check if player is grounded.

---

### 4. Ping Message
**Direction:** Bidirectional (Client ↔ Server)  
**Purpose:** Keep connection alive, measure latency

```typescript
interface PingMessage {
  t: "ping";
  ts: number;          // Sent timestamp
}
```

**Example:**
```json
{
  "t": "ping",
  "ts": 1703174400000
}
```

---

### 5. Pong Message
**Direction:** Server → Client, Client → Server  
**Purpose:** Response to ping

```typescript
interface PongMessage {
  t: "pong";
  ts: number;          // Original ping timestamp
  serverTs?: number;   // Server timestamp (optional)
}
```

**Example:**
```json
{
  "t": "pong",
  "ts": 1703174400000,
  "serverTs": 1703174400020
}
```

**Latency Calculation:**
```typescript
const latency = Date.now() - message.ts;
```

---

### 6. Error Message
**Direction:** Server → Client  
**Purpose:** Notify client of errors

```typescript
interface ErrorMessage {
  t: "error";
  code: string;        // Error code (e.g., "ROOM_NOT_FOUND")
  message: string;     // Human-readable message
}
```

**Example:**
```json
{
  "t": "error",
  "code": "ROOM_FULL",
  "message": "Room ABC123 already has a controller"
}
```

**Common Error Codes:**
- `ROOM_NOT_FOUND`: Invalid room code
- `ROOM_FULL`: Room already has max clients
- `INVALID_MESSAGE`: Malformed JSON or unknown type

---

### 7. Connected Message
**Direction:** Server → Game  
**Purpose:** Notify game that controller connected

```typescript
interface ConnectedMessage {
  t: "connected";
  role: "controller";
  room: string;
}
```

**Example:**
```json
{
  "t": "connected",
  "role": "controller",
  "room": "ABC123"
}
```

---

### 8. Disconnected Message
**Direction:** Server → Game  
**Purpose:** Notify game that controller disconnected

```typescript
interface DisconnectedMessage {
  t: "disconnected";
  role: "controller";
  room: string;
}
```

**Example:**
```json
{
  "t": "disconnected",
  "role": "controller",
  "room": "ABC123"
}
```

---

## Room System

### Room Codes
- **Format:** 4-6 alphanumeric characters (case-insensitive)
- **Example:** `ABC123`, `GAME01`
- **Generation:** Random or user-provided

### Room Lifecycle
1. **Creation:** First client (game) creates room
2. **Join:** Controller joins with matching room code
3. **Full:** Max 1 game + 1 controller per room
4. **Cleanup:** Room deleted when empty

---

## Timing & Performance

### Send Rates
- **Stick Messages:** 30-60 Hz (throttled)
- **Jump Messages:** On event only
- **Ping Messages:** Every 5 seconds

### Latency Targets
- **End-to-end:** <100ms (phone → server → game)
- **Network:** <50ms (local WiFi)

### Message Size
- **Average:** ~50-100 bytes per message
- **Peak Bandwidth:** ~6 KB/s @ 60 Hz

---

## Security Considerations

1. **Room Isolation:** Messages only forwarded within same room
2. **Rate Limiting:** Max 100 messages/second per client
3. **Validation:** All numeric values clamped to valid ranges
4. **No Authentication:** Trust local network (not for production)

---

## Error Handling

### Client Disconnection
- Server removes client from room
- Notifies other clients in room
- Room deleted if empty

### Invalid Messages
- Server sends error message
- Does not close connection
- Logs warning

### Network Issues
- Clients implement reconnection logic
- Exponential backoff (1s, 2s, 4s, 8s max)
- Game shows "Controller disconnected" UI

---

## TypeScript Definitions

```typescript
// All message types
type Message =
  | HelloMessage
  | StickMessage
  | JumpMessage
  | PingMessage
  | PongMessage
  | ErrorMessage
  | ConnectedMessage
  | DisconnectedMessage;

// Message parser
function parseMessage(data: string): Message {
  const msg = JSON.parse(data);
  if (!msg.t) throw new Error("Missing type field");
  return msg as Message;
}

// Message sender
function sendMessage(ws: WebSocket, msg: Message): void {
  ws.send(JSON.stringify(msg));
}
```

---

## Examples

### Complete Session

**Controller Connects:**
```json
→ {"t":"hello","role":"controller","room":"ABC123"}
← {"t":"connected","role":"game","room":"ABC123"}
```

**Controller Sends Input:**
```json
→ {"t":"stick","x":0.3,"y":0,"ts":1703174400000}
→ {"t":"stick","x":0.5,"y":0,"ts":1703174400033}
→ {"t":"jump","ts":1703174400100}
→ {"t":"stick","x":0.2,"y":0,"ts":1703174400133}
```

**Controller Disconnects:**
```json
← {"t":"disconnected","role":"controller","room":"ABC123"}
```

---

## Versioning

**Current Version:** 1.0

**Future Additions:**
- Button press messages (A/B/X/Y)
- Haptic feedback commands (game → controller)
- Multiple controller support
- Voice chat (WebRTC)

---

## Testing Tools

### Manual Testing
```bash
# Install wscat
npm install -g wscat

# Connect to server
wscat -c ws://localhost:3001

# Send hello message
{"t":"hello","role":"game","room":"TEST"}

# Send stick message
{"t":"stick","x":0.5,"y":0,"ts":1703174400000}
```

### Automated Testing
- Use `ws` library in Node.js
- Send message sequences
- Verify routing logic

---

## Changelog

### v1.0 (2025-12-18)
- Initial protocol definition
- Basic message types (hello, stick, jump, ping/pong)
- Room system
