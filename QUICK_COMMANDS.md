# Quick Commands Reference

## Initial Setup

```bash
# Clone/navigate to project
cd jj-game

# Install all dependencies (run once)
npm install
```

---

## Development

### 🚀 Quick Start (Windows - Recommended)

**Automated startup with Cloudflare Tunnel:**

```powershell
# Starts everything: Controller + Tunnel + Server + Game
.\start-all.ps1
```

This will:
1. Start controller on port 3002
2. Create Cloudflare Tunnel (HTTPS)
3. Start WebSocket server
4. Start game on port 3003
5. Show you the tunnel URL

**Then:**
- Open `http://localhost:3003` (game)
- Scan QR code with your phone!

---

### Option 1: All servers at once (separate terminals recommended)

**Terminal 1: Server**
```bash
npm run dev:server
```

**Terminal 2: Controller**
```bash
npm run dev:controller
```

**Terminal 3: Game**
```bash
npm run dev:game
```

### Option 2: Single command (Windows - use PowerShell)

```powershell
# Start all 3 servers
npm run dev
```

**Note:** On Windows, use separate terminals for better control.

---

## Build

```bash
# Build all apps
npm run build

# Build specific app
npm run build --workspace=apps/server
npm run build --workspace=apps/controller
npm run build --workspace=apps/game
```

---

## Code Quality

```bash
# Check formatting
npm run format:check

# Auto-fix formatting
npm run format

# Run linter
npm run lint
```

---

## HTTPS Setup (for mobile testing)

### Option 1: mkcert

```bash
# Install mkcert (Windows with Chocolatey)
choco install mkcert

# Create local CA
mkcert -install

# Create certs directory
mkdir certs

# Generate certificates (replace IP with yours)
mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 192.168.1.100

# Restart servers
npm run dev
```

### Option 2: Cloudflare Tunnel (easiest)

```bash
# Install cloudflared
npm install -g cloudflared

# Terminal 1: Start controller
npm run dev:controller

# Terminal 2: Create tunnel
cloudflared tunnel --url http://localhost:3002

# Use the https://...trycloudflare.com URL on your phone
```

---

## Testing

### Find your local IP

**Windows:**
```powershell
ipconfig
```

**macOS:**
```bash
ipconfig getifaddr en0
```

**Linux:**
```bash
hostname -I | awk '{print $1}'
```

### Test URLs

- **Game (Desktop):** `http://localhost:3003`
- **Controller (Desktop):** `http://localhost:3002`
- **Controller (Phone):** `https://<your-ip>:3002?room=ABC123`

---

## Common Issues

### "Cannot connect to server" on phone

```bash
# Check firewall (Windows)
# Open Windows Defender Firewall
# Allow ports 3001, 3002, 3003

# Or temporarily disable
# (Settings → Windows Security → Firewall → Turn off)
```

### "Motion sensors not available" on iOS

```bash
# Make sure you're using HTTPS
# iOS requires secure context for sensors
```

### Port already in use

```bash
# Kill process on port (Windows)
netstat -ano | findstr :3001
taskkill /PID <PID> /F

# Or change port in package.json
```

---

## Useful Development Commands

### Check server status

```bash
# Health check
curl http://localhost:3001/health
```

### Test WebSocket (using wscat)

```bash
# Install wscat globally
npm install -g wscat

# Connect to server
wscat -c ws://localhost:3001

# Send hello message
{"t":"hello","role":"game","room":"TEST"}
```

### Monitor network traffic

**Browser DevTools:**
- F12 → Network → WS (WebSocket filter)
- Console → See connection logs

---

## File Locations

| What | Where |
|------|-------|
| Server code | `apps/server/src/` |
| Controller code | `apps/controller/src/` |
| Game code | `apps/game/src/` |
| HTTPS certs | `certs/` (create if needed) |
| Documentation | `docs/` |
| Config | Root: `.eslintrc.json`, `.prettierrc` |

---

## Environment Variables

Create `.env.local` in app folders if needed:

**apps/controller/.env.local:**
```
VITE_WS_URL=wss://192.168.1.100:3001
```

**apps/game/.env.local:**
```
VITE_WS_URL=wss://192.168.1.100:3001
```

---

## Performance Tuning

### Reduce controller send rate (lower bandwidth)

Edit `apps/controller/src/App.tsx`:
```typescript
const interval = setInterval(() => {
  // ...
}, 50); // Change from 33 to 50 (30Hz → 20Hz)
```

### Adjust jump sensitivity

Edit `apps/controller/src/App.tsx`:
```typescript
if (magnitude > 20 && ...) // Increase from 15 to 20
```

### Adjust tilt sensitivity

Edit `apps/controller/src/App.tsx`:
```typescript
const MAX_TILT = 40; // Increase from 30 (less sensitive)
const DEADZONE = 10; // Increase from 5 (bigger deadzone)
```

---

## Git Commands (for version control)

```bash
# Initialize git (if not already)
git init

# Add all files
git add .

# Commit
git commit -m "Initial commit: Phone Controller → Phaser Game"

# Create .gitignore (already exists)
# Make sure certs/ is ignored!
```

---

## Cleanup

```bash
# Remove node_modules (free up space)
rm -rf node_modules apps/*/node_modules

# Remove build outputs
rm -rf apps/*/dist

# Re-install
npm install
```

---

## Production Build & Run

```bash
# Build all
npm run build

# Run server in production mode
cd apps/server
npm start

# Serve static files (controller & game)
# Use any static file server, e.g., http-server
npx http-server apps/controller/dist -p 3002
npx http-server apps/game/dist -p 3003
```

---

## Documentation

| File | Description |
|------|-------------|
| [README.md](README.md) | Main documentation |
| [PLAN.md](PLAN.md) | Implementation plan |
| [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md) | Project summary |
| [docs/PROTOCOL.md](docs/PROTOCOL.md) | WebSocket protocol |
| [docs/TESTING.md](docs/TESTING.md) | Testing guide |
| [docs/HTTPS.md](docs/HTTPS.md) | HTTPS setup |

---

## Quick Start Checklist

- [ ] `npm install`
- [ ] `npm run dev`
- [ ] Open `http://localhost:3003` (game)
- [ ] Open `http://localhost:3002` (controller)
- [ ] Test with keyboard (game)
- [ ] Setup HTTPS (for phone)
- [ ] Test on phone
- [ ] 🎉 Play!

---

**Happy Coding!** 🚀
