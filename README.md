# Phone Controller → Phaser Game

A web-based system where your smartphone acts as a wireless game controller for a Phaser 3 game running in your browser. Tilt your phone to move the character, shake it to jump!

## Features

- 🎮 **Phone as Controller**: Use your phone's gyroscope and accelerometer as a game controller
- 🎯 **Low Latency**: WebSocket communication for real-time control (~30-60 Hz)
- 🔒 **Room System**: Isolated rooms to prevent interference from other players
- 📱 **Cross-Platform**: Works on iOS (Safari) and Android (Chrome)
- 🎨 **Phaser 3 Game**: Simple platformer with physics
- 🔧 **TypeScript**: Fully typed codebase

## Quick Start

### Prerequisites

- Node.js 20+ and npm 10+
- Two devices on the same WiFi network:
  - **Desktop/Laptop**: Run the game
  - **Smartphone**: Use as controller

### Installation

```bash
# Clone the repository (or navigate to project folder)
cd jj-game

# Install all dependencies
npm install

# Start all servers (WebSocket + Controller + Game)
npm run dev
```

**OR use the automated script (Windows):**

```powershell
# Starts everything including Cloudflare Tunnel
.\start-all.ps1
```

This will start:
- WebSocket Server: `http://localhost:3001`
- Controller App: `http://localhost:3002` (+ Cloudflare Tunnel)
- Game App: `http://localhost:3003`

### Playing the Game

**Easy Way (with QR Code):**

1. **On your laptop**, run:
   ```powershell
   .\start-all.ps1
   ```

2. **On your laptop**, open `http://localhost:3003` in a browser
   - You'll see a **QR code** in the top-right corner
   
3. **Wait for QR code** - The script will:
   - Start Cloudflare Tunnel
   - Extract the tunnel URL automatically
   - Configure the game to use it
   - Display QR code with the correct URL

4. **On your phone**, scan the QR code with your camera
   - It will open the controller with the correct room automatically!
   - The QR code now points to your Cloudflare Tunnel URL!

5. **On your phone**:
   - Tap **"Enable Sensors"** and grant motion permissions
   - Tap **"Calibrate"** to set the neutral position
   - Tilt your phone left/right to move the character
   - Shake your phone or tap **"JUMP"** to jump

**Manual Way:**

1. **On your laptop**, open `http://localhost:3003` in a browser
   - You'll see a room code (e.g., `ABC123`)
   - Note the Controller URL shown on screen

2. **On your phone**, open the Cloudflare Tunnel URL shown in terminal:
   - URL format: `https://...trycloudflare.com?room=ABC123`
   - Make sure to include the room code from step 1

3. **On your phone**:
   - Tap **"Enable Sensors"** and grant motion permissions
   - Tap **"Calibrate"** to set the neutral position
   - Tilt your phone left/right to move the character
   - Shake your phone or tap **"JUMP"** to jump

4. **Play!** Your character should now respond to phone movements

## How It Works

```
┌──────────┐         ┌────────┐         ┌──────┐
│  Phone   │         │WebSocket│         │ Game │
│Controller│────────>│ Server  │────────>│(Laptop)
└──────────┘         └────────┘         └──────┘
   Sensors          ws://3001           Phaser 3
```

1. **Controller** reads phone sensors (DeviceMotion/Orientation API)
2. Processes data: calibration → smoothing → normalization
3. Sends via WebSocket: `{ t: "stick", x: -0.5, y: 0, ts: ... }`
4. **Server** routes messages to the correct room
5. **Game** receives input and moves the character

## Project Structure

```
jj-game/
├── apps/
│   ├── server/          # WebSocket server (Node.js + ws)
│   │   └── src/
│   │       ├── index.ts # Main server
│   │       └── types.ts # Message types
│   ├── controller/      # Phone controller (React + Vite)
│   │   └── src/
│   │       ├── App.tsx  # Main controller UI
│   │       └── types.ts # Message types
│   └── game/            # Phaser 3 game (Vite)
│       └── src/
│           ├── main.ts  # Phaser config
│           ├── scene.ts # Game scene
│           └── socket.ts # WebSocket client
├── docs/
│   ├── PROTOCOL.md      # WebSocket protocol spec
│   └── TESTING.md       # Testing guide
├── PLAN.md              # Implementation plan
└── package.json         # Monorepo root
```

## Development

### Individual Apps

```bash
# Run only the server
npm run dev:server

# Run only the controller
npm run dev:controller

# Run only the game
npm run dev:game
```

### Building

```bash
# Build all apps
npm run build

# Build specific app
npm run build --workspace=apps/server
```

### Linting & Formatting

```bash
# Check formatting
npm run format:check

# Auto-fix formatting
npm run format

# Lint all workspaces
npm run lint
```

## HTTPS Setup (Required for iOS/Android)

**Important:** Mobile browsers require HTTPS to access motion sensors.

### Option 1: mkcert (Recommended for Development)

1. Install [mkcert](https://github.com/FiloSottile/mkcert):
   ```bash
   # Windows (with Chocolatey)
   choco install mkcert
   
   # macOS
   brew install mkcert
   ```

2. Create local CA and certificates:
   ```bash
   mkcert -install
   mkcert localhost 192.168.1.100  # Replace with your IP
   ```

3. Update server to use HTTPS (see `docs/HTTPS.md` for details)

4. Trust certificate on phone:
   - iOS: Settings → General → About → Certificate Trust Settings
   - Android: Settings → Security → Install from storage

### Option 2: Cloudflare Tunnel (Easiest)

```bash
# Install cloudflared
npm install -g cloudflared

# Create tunnel
cloudflared tunnel --url http://localhost:3002
```

Copy the `https://...trycloudflare.com` URL to your phone.

See [docs/HTTPS.md](docs/HTTPS.md) for detailed instructions.

## Controls

### Phone Controller

- **Tilt Left/Right**: Move character horizontally
- **Shake/Rapid Movement**: Jump (acceleration spike >15 m/s²)
- **Jump Button**: Manual jump (fallback)
- **Calibrate Button**: Set neutral position

### Keyboard Fallback (Game)

- **Arrow Keys** or **WASD**: Move
- **Space**: Jump

## Troubleshooting

### Controller not connecting

1. Check that all three servers are running (`npm run dev`)
2. Verify devices are on the same WiFi network
3. Check firewall isn't blocking ports 3001-3003
4. Try `http://<laptop-ip>:3002?room=<room-code>`

### "Motion sensors not available" on iPhone

1. Ensure you're using **HTTPS** (not HTTP)
2. Safari only: Must use actual device (simulator won't work)
3. Grant permissions when prompted
4. Check Settings → Safari → Motion & Orientation Access → ON

### Sensors not responding (Beta/Gamma stay at 0)

**This is a common issue! See detailed guide:**
- [docs/SENSORS_DEBUG.md](docs/SENSORS_DEBUG.md) - Complete diagnostic guide

**Quick fix:**
1. ✅ Use HTTPS (required!)
2. ✅ Click "Enable Sensors" button
3. ✅ Allow permissions when prompted
4. ✅ Reload page after granting permissions
5. ✅ Check "Sensor Status" in debug panel

### Jump not working

1. Use the manual "JUMP" button as fallback
2. Adjust jump threshold in `controller/src/App.tsx` (line with `magnitude > 15`)
3. Make sure you're shaking the phone vertically (up/down)

### High latency

1. Use 5GHz WiFi if available (less interference)
2. Reduce send rate in controller (increase interval from 33ms to 50ms)
3. Ensure WebSocket server is running locally (not tunneled)

## Performance

- **Latency**: ~50-100ms (phone → game)
- **Send Rate**: ~30 Hz (configurable)
- **Bandwidth**: ~6 KB/s per controller
- **Supported Devices**: iOS 13+, Android 5+ (Chrome)

## Technology Stack

- **Backend**: Node.js 20, Express, ws (WebSocket)
- **Controller**: React 18, TypeScript 5, Vite 5
- **Game**: Phaser 3.80, TypeScript 5, Vite 5
- **Protocol**: WebSocket (JSON messages)
- **Tooling**: ESLint, Prettier, npm workspaces

## Documentation

- [PLAN.md](PLAN.md) - Implementation plan and progress
- [docs/PROTOCOL.md](docs/PROTOCOL.md) - WebSocket message specifications
- [docs/TESTING.md](docs/TESTING.md) - Testing guide for mobile devices
- [docs/HTTPS.md](docs/HTTPS.md) - HTTPS setup instructions

## Roadmap

- [ ] QR code generation for easy controller pairing
- [ ] Multiple controller support
- [ ] Haptic feedback (controller vibration)
- [ ] More game levels
- [ ] Sound effects
- [ ] Better visuals (sprites, animations)

## License

MIT

## Contributing

Pull requests welcome! Please read the [PLAN.md](PLAN.md) for current progress and planned features.

---

**Enjoy controlling games with your phone!** 🎮📱
