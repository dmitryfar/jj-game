# Phone Controller → Phaser Game: Implementation Plan

**Last updated:** 2025-12-18  
**Status:** 🚧 In Progress

---

## Project Overview

A web-based system where a smartphone acts as a wireless controller for a Phaser game running in a browser. The phone reads device sensors (tilt + sharp movements) and transmits control signals via WebSocket to the game.

### Key Requirements

- **Phone Controller**: React web app reading DeviceMotion/DeviceOrientation APIs
- **Game**: Phaser 3 browser game with character movement and jumping
- **Communication**: WebSocket server (no Bluetooth)
- **Security**: HTTPS for sensor access on iOS/Android
- **UX**: Room codes, QR codes, calibration, debug UI

---

## Implementation Phases

### ✅ Phase 0: Planning & Architecture
**Goal:** Create detailed plan and project structure  
**Status:** 🚧 In Progress

**Tasks:**
- [x] Create PLAN.md with phases and acceptance criteria
- [ ] Design monorepo structure (apps/server, apps/controller, apps/game)
- [ ] Define WebSocket protocol (JSON messages)
- [ ] Choose HTTPS strategy (mkcert vs tunnel)
- [ ] Create PROTOCOL.md documentation

**Acceptance Criteria:**
- Clear folder structure defined
- All dependencies listed
- Protocol documented

**Risks:**
- iOS/Android sensor API differences
- HTTPS certificate trust on mobile devices

---

### 🔲 Phase 1: Bootstrap Projects
**Goal:** Set up all 3 apps with basic "Hello World"  
**Status:** Not Started

**Tasks:**
- [ ] Initialize package.json (root + workspaces)
- [ ] Setup apps/server (Node.js + Express + ws)
- [ ] Setup apps/controller (Vite + React + TypeScript)
- [ ] Setup apps/game (Vite + Phaser 3 + TypeScript)
- [ ] Add ESLint + Prettier configuration
- [ ] Create npm scripts (dev, build, start)

**Acceptance Criteria:**
- `npm install` works
- `npm run dev` starts all 3 apps
- Each app shows "Hello World" in browser

**Dependencies:** None

---

### 🔲 Phase 2: WebSocket Protocol Implementation
**Goal:** Establish reliable WS communication  
**Status:** Not Started

**Tasks:**
- [ ] Implement WS server with message routing
- [ ] Create shared TypeScript types for messages
- [ ] Add connection/disconnection handling
- [ ] Implement basic room system (simple ID matching)
- [ ] Add heartbeat/ping-pong for connection health
- [ ] Create PROTOCOL.md with message specs

**Message Types:**
```typescript
{ t: "hello", role: "controller" | "game", room: string }
{ t: "stick", x: number, y: number, ts: number }
{ t: "jump", ts: number }
{ t: "ping", ts: number }
{ t: "pong", ts: number }
```

**Acceptance Criteria:**
- Controller can connect to server
- Game can connect to server
- Messages flow: controller → server → game
- Rooms isolate different controller/game pairs

**Dependencies:** Phase 1

---

### 🔲 Phase 3: Proof of Concept (PoC)
**Goal:** Show raw sensor data in game browser  
**Status:** Not Started

**Tasks:**
- [ ] Controller: Request sensor permissions (iOS/Android)
- [ ] Controller: Read DeviceMotion/DeviceOrientation
- [ ] Controller: Send raw data via WebSocket
- [ ] Game: Display received data in debug panel
- [ ] Test on desktop browser (simulated data)

**Acceptance Criteria:**
- "Enable Sensors" button works
- Raw α/β/γ angles visible in game
- Data updates at ~30-60 Hz
- Works without HTTPS (localhost only)

**Dependencies:** Phase 2

---

### 🔲 Phase 4: Controller Refinement
**Goal:** Production-ready controller with calibration  
**Status:** Not Started

**Tasks:**
- [ ] Implement calibration ("zero position")
- [ ] Add EMA smoothing filter
- [ ] Add deadzone (ignore small tilts)
- [ ] Normalize stick values to [-1, 1]
- [ ] Implement jump gesture detection (acceleration spike)
- [ ] Add manual "Jump" button (fallback)
- [ ] Create debug UI (current x/y, permission status, send rate)
- [ ] Add visual feedback (tilt indicator)

**Sensor Processing Pipeline:**
```
Raw sensor → Calibration offset → EMA smoothing → Deadzone → Normalize → WebSocket
```

**Jump Detection:**
- Use `acceleration` (without gravity) magnitude
- Threshold: ~15-20 m/s²
- Cooldown: 500ms to prevent double-jumps

**Acceptance Criteria:**
- Calibration sets neutral position
- Smooth stick values without jitter
- Jump gesture triggers reliably
- Manual jump button always works
- Debug panel shows live values

**Dependencies:** Phase 3

---

### 🔲 Phase 5: HTTPS Strategy Implementation
**Goal:** Enable sensor access on iOS/Android  
**Status:** Not Started

**Primary Strategy: mkcert (Local Development)**

**Tasks:**
- [ ] Add mkcert installation instructions (README)
- [ ] Generate local CA + certificates
- [ ] Configure server to use HTTPS
- [ ] Document iOS certificate trust process
- [ ] Document Android certificate trust process
- [ ] Test on iOS Safari
- [ ] Test on Android Chrome

**Alternative Strategy: Cloudflare Tunnel**
- [ ] Document tunnel setup as alternative
- [ ] Add npm script for tunnel mode

**Acceptance Criteria:**
- HTTPS works on local network (e.g., https://192.168.1.x:3000)
- iOS Safari grants sensor permissions
- Android Chrome grants sensor permissions
- Clear setup instructions in README

**Dependencies:** Phase 4

**Risks:**
- Certificate trust issues on iOS/Android
- Network firewall blocking local HTTPS

---

### 🔲 Phase 6: Game Implementation
**Goal:** Fully playable Phaser game with physics  
**Status:** Not Started

**Tasks:**
- [ ] Create Phaser scene with platform
- [ ] Add player sprite (simple rectangle/circle)
- [ ] Implement Arcade Physics
- [ ] Add horizontal movement from stick.x
- [ ] Add jump on "jump" event (only when grounded)
- [ ] Add gravity and collision detection
- [ ] Create simple level layout
- [ ] Add visual feedback (jump animation, movement)
- [ ] Test keyboard fallback (WASD + Space)

**Physics Parameters:**
- Gravity: 800
- Player speed: stick.x × 200
- Jump velocity: -400
- Ground check: player.body.touching.down

**Acceptance Criteria:**
- Character moves left/right smoothly
- Jump works (with ground check)
- Physics feels responsive
- No input lag (<100ms)

**Dependencies:** Phase 5

---

### 🔲 Phase 7: Rooms & QR Codes
**Goal:** Easy pairing of controller and game  
**Status:** Not Started

**Tasks:**
- [ ] Generate short room codes (4-6 chars)
- [ ] Display room code in game UI
- [ ] Generate QR code with controller URL + room
- [ ] Add room input in controller UI
- [ ] Auto-join room from QR scan
- [ ] Show connection status (waiting/connected)

**Room Code Format:**
- Example: `ABC123`
- Case-insensitive
- Auto-generated or custom

**QR Code:**
- Contains: `https://<host>/controller?room=ABC123`
- Library: `qrcode` (npm package)

**Acceptance Criteria:**
- Game shows QR code on load
- Scanning QR opens controller with room pre-filled
- Only matching room controller/game connect

**Dependencies:** Phase 6

---

### 🔲 Phase 8: Testing & Documentation
**Goal:** Production-ready documentation  
**Status:** Not Started

**Tasks:**
- [ ] Write comprehensive README.md
- [ ] Create docs/TESTING.md (step-by-step)
- [ ] Test on iPhone (Safari)
- [ ] Test on Android (Chrome)
- [ ] Test on different WiFi networks
- [ ] Record demo video/GIF
- [ ] Add troubleshooting section

**Documentation Structure:**
```
README.md - Quick start, features, tech stack
docs/PROTOCOL.md - WebSocket message specs
docs/TESTING.md - How to test on phone
docs/HTTPS.md - HTTPS setup guide
```

**Acceptance Criteria:**
- New user can set up project in <15 min
- All edge cases documented
- Works on iOS + Android

**Dependencies:** Phase 7

---

### 🔲 Phase 9: Polish & Optimization
**Goal:** Production-quality UX  
**Status:** Not Started

**Tasks:**
- [ ] Add loading states
- [ ] Add error messages (connection lost, etc.)
- [ ] Optimize WebSocket send rate (throttle to 30Hz)
- [ ] Add reconnection logic
- [ ] Add visual theme/styling
- [ ] Add sound effects (optional)
- [ ] Performance profiling
- [ ] Mobile responsive design

**Acceptance Criteria:**
- No console errors
- Graceful error handling
- Polished UI/UX
- <50ms latency

**Dependencies:** Phase 8

---

## Technical Decisions

### HTTPS Strategy
**Chosen:** mkcert (local development)  
**Reasoning:**
- No external dependencies
- Full control
- Works offline
- Better for development iteration

**Alternative:** Cloudflare Tunnel (easier setup, but requires internet)

### Monorepo Structure
```
jj-game/
├── apps/
│   ├── server/       # Node.js WebSocket server
│   ├── controller/   # React phone controller
│   └── game/         # Phaser 3 game
├── docs/             # Documentation
├── package.json      # Root (workspaces)
└── PLAN.md
```

### Tech Stack
- **Server:** Node.js 20+, Express, ws
- **Controller:** Vite, React 18, TypeScript 5
- **Game:** Vite, Phaser 3.80+, TypeScript 5
- **Tooling:** ESLint, Prettier, npm workspaces

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| iOS sensor permission denied | Clear instructions + fallback button controls |
| Network latency | Optimize send rate, local network only |
| Jump gesture unreliable | Manual jump button always available |
| HTTPS cert trust issues | Detailed setup guide with screenshots |
| Browser compatibility | Test on Safari + Chrome, document requirements |

---

## Success Metrics

- [ ] Controller connects to game in <30 seconds
- [ ] Latency <100ms (phone → game)
- [ ] Jump detection accuracy >90%
- [ ] Works on iOS Safari + Android Chrome
- [ ] Complete documentation

---

## Current Progress

**Phase 0:** 🚧 In Progress (Creating plan)  
**Next Steps:**
1. Finalize PLAN.md ✓
2. Create folder structure
3. Bootstrap projects
4. Implement PoC

---

## Notes

- **Device Testing Required:** Real iPhone + Android device needed for final testing
- **WiFi Requirement:** Both devices must be on same network (or hotspot)
- **Browser Support:** Safari 13+, Chrome 67+ (for DeviceMotion API)
