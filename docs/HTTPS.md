# HTTPS Setup Guide

**Why HTTPS is Required:** iOS Safari and most modern mobile browsers require a secure context (HTTPS) to access device motion and orientation sensors. Without HTTPS, the DeviceMotion API will not be available.

---

## Option 1: mkcert (Recommended for Development)

**Best for:** Local development, full control, offline work

### Step 1: Install mkcert

#### Windows
```powershell
# Using Chocolatey
choco install mkcert

# Using Scoop
scoop bucket add extras
scoop install mkcert

# Manual download
# Visit: https://github.com/FiloSottile/mkcert/releases
```

#### macOS
```bash
brew install mkcert
brew install nss # For Firefox support
```

#### Linux
```bash
# Arch Linux
sudo pacman -S mkcert

# Ubuntu/Debian
sudo apt install libnss3-tools
wget https://github.com/FiloSottile/mkcert/releases/download/v1.4.4/mkcert-v1.4.4-linux-amd64
chmod +x mkcert-v1.4.4-linux-amd64
sudo mv mkcert-v1.4.4-linux-amd64 /usr/local/bin/mkcert
```

### Step 2: Create Local Certificate Authority

```bash
# Create local CA and install it in system trust store
mkcert -install
```

This will:
- Generate a local certificate authority
- Install it in your system's trust store
- Store CA files in a secure location

### Step 3: Generate Certificates

```bash
# Navigate to project root
cd jj-game

# Create certs directory
mkdir certs

# Find your local IP address
# Windows: ipconfig
# macOS/Linux: ifconfig | grep "inet "

# Generate certificate for localhost and your local IP
mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 192.168.1.100
mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 192.168.1.35 jj-server.serveousercontent.com

# Replace 192.168.1.100 with YOUR actual local IP
```

**Example output:**
```
Created a new certificate valid for the following names 📜
 - "localhost"
 - "192.168.1.100"

The certificate is at "certs/cert.pem" and the key at "certs/key.pem" ✅
```

### Step 4: Update Server to Use HTTPS

Create `apps/server/src/https.ts`:

```typescript
import { readFileSync } from 'fs';
import { resolve } from 'path';

export function getHTTPSOptions() {
  try {
    return {
      key: readFileSync(resolve(process.cwd(), '../../certs/key.pem')),
      cert: readFileSync(resolve(process.cwd(), '../../certs/cert.pem')),
    };
  } catch (err) {
    console.warn('[HTTPS] Certificates not found, running in HTTP mode');
    return null;
  }
}
```

Update `apps/server/src/index.ts`:

```typescript
import https from 'https';
import { getHTTPSOptions } from './https.js';

// Replace createServer with:
const httpsOptions = getHTTPSOptions();
const server = httpsOptions 
  ? https.createServer(httpsOptions, app)
  : createServer(app);
```

### Step 5: Update Vite Configs

Update `apps/controller/vite.config.ts`:

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

const certPath = path.resolve(__dirname, '../../certs/cert.pem');
const keyPath = path.resolve(__dirname, '../../certs/key.pem');

const httpsOptions = fs.existsSync(certPath) && fs.existsSync(keyPath)
  ? {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    }
  : undefined;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3002,
    host: true,
    https: httpsOptions,
  },
});
```

Do the same for `apps/game/vite.config.ts`.

### Step 6: Update WebSocket URLs

Update `.env.local` files (create if doesn't exist):

**apps/controller/.env.local:**
```
VITE_WS_URL=wss://localhost:3001
```

**apps/game/.env.local:**
```
VITE_WS_URL=wss://localhost:3001
```

### Step 7: Trust Certificate on Mobile Devices

#### iOS (iPhone/iPad)

1. **Send certificate to device:**
   - Email `certs/cert.pem` to yourself, or
   - Use AirDrop, or
   - Host it temporarily: `python -m http.server 8000` in `certs/` folder

2. **Install certificate:**
   - Open `cert.pem` on iPhone
   - Tap "Allow" to download profile
   - Go to **Settings → General → VPN & Device Management**
   - Tap the profile → Install
   - Enter passcode
   - Tap "Install" again

3. **Trust certificate:**
   - Go to **Settings → General → About → Certificate Trust Settings**
   - Enable toggle for "mkcert ..." certificate
   - Tap "Continue"

4. **Verify:**
   - Open Safari
   - Navigate to `https://<laptop-ip>:3002`
   - Should load without warning

#### Android

1. **Send certificate to device:**
   - Email `certs/cert.pem` to yourself
   - Download on Android device

2. **Install certificate:**
   - Go to **Settings → Security → Encryption & credentials**
   - Tap **Install a certificate → CA certificate**
   - Tap "Install anyway" (if warned)
   - Select `cert.pem` from downloads
   - Name it "mkcert local dev"

3. **Verify:**
   - Open Chrome
   - Navigate to `https://<laptop-ip>:3002`
   - Should load without warning

---

## Option 2: Cloudflare Tunnel (Easiest, Requires Internet)

**Best for:** Quick testing, no certificate setup

### Step 1: Install Cloudflare Tunnel

```bash
# Windows (via Chocolatey)
choco install cloudflared

# macOS
brew install cloudflare/cloudflare/cloudflared

# Linux
wget https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared-linux-amd64.deb
```

### Step 2: Start Tunnel

```bash
# Make sure controller is running on port 3002
npm run dev:controller

# In another terminal, create tunnel
cloudflared tunnel --url http://localhost:3002
```

**Output:**
```
2025-12-18T12:00:00Z INF +--------------------------------------------------------------------------------------------+
2025-12-18T12:00:00Z INF |  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable): |
2025-12-18T12:00:00Z INF |  https://abc-def-123.trycloudflare.com                                                    |
2025-12-18T12:00:00Z INF +--------------------------------------------------------------------------------------------+
```

### Step 3: Use the HTTPS URL

Copy the `https://...trycloudflare.com` URL and open it on your phone!

**Note:** This URL is public and temporary. Don't share it.

### Step 4: Optional - Add npm Script

Add to `package.json`:

```json
{
  "scripts": {
    "tunnel": "cloudflared tunnel --url http://localhost:3002"
  }
}
```

Usage:
```bash
npm run dev:controller  # Terminal 1
npm run tunnel          # Terminal 2
```

---

## Option 3: ngrok (Alternative Tunnel)

### Step 1: Install ngrok

```bash
# Windows (via Chocolatey)
choco install ngrok

# macOS
brew install ngrok

# Or download from https://ngrok.com/download
```

### Step 2: Start Tunnel

```bash
ngrok http 3002
```

**Output:**
```
Forwarding  https://abc123.ngrok.io -> http://localhost:3002
```

### Step 3: Use the HTTPS URL

Open `https://abc123.ngrok.io` on your phone.

**Note:** Free tier has rate limits and random URLs.

---

## Comparison

| Feature | mkcert | Cloudflare Tunnel | ngrok |
|---------|--------|-------------------|-------|
| Setup Complexity | Medium | Easy | Easy |
| Internet Required | No | Yes | Yes |
| Offline Work | ✅ | ❌ | ❌ |
| Performance | Best | Good | Good |
| Trust Setup | Required | Not needed | Not needed |
| URL Stability | Stable (IP-based) | Random | Random (free tier) |
| Privacy | Best (local only) | Medium | Medium |
| Rate Limits | None | None | Yes (free tier) |

---

## Troubleshooting

### "NET::ERR_CERT_AUTHORITY_INVALID" on phone

- **mkcert:** Certificate not trusted on device → Follow trust steps
- **Solution:** Re-install certificate, enable in trust settings

### "This site can't be reached"

- **Check IP:** Use `ipconfig` (Windows) or `ifconfig` (macOS/Linux)
- **Check WiFi:** Both devices on same network
- **Check firewall:** Allow ports 3001-3003
- **Try:** Disable Windows Defender Firewall temporarily

### "Motion & Orientation access denied" even with HTTPS

- **iOS:** Settings → Safari → Motion & Orientation Access → ON
- **Reload page:** Hard refresh (Cmd+Shift+R or Ctrl+Shift+R)
- **Try different browser:** Safari vs Chrome

### mkcert certificates not working after reinstall

```bash
# Remove old CA
mkcert -uninstall

# Reinstall
mkcert -install

# Regenerate certificates
mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 192.168.1.100
```

### Cloudflare tunnel shows "This website is offline"

- **Wait:** Tunnel takes ~30 seconds to activate
- **Check:** Controller app is running (`npm run dev:controller`)
- **Retry:** Close tunnel (Ctrl+C) and restart

---

## Security Notes

1. **mkcert CA is private:** Never share `rootCA-key.pem`
2. **Tunnels are public:** Anyone with the URL can access
3. **Development only:** Don't use mkcert in production
4. **Remove certificates:** After development, uninstall from mobile devices

---

## Production Deployment

For production (hosting publicly):

1. Use a real domain (e.g., `controller.example.com`)
2. Get SSL certificate from Let's Encrypt (free)
3. Use proper authentication (not just room codes)
4. Deploy to a cloud provider (Vercel, Netlify, Railway)

---

## Quick Reference

### Find Your Local IP

**Windows:**
```powershell
ipconfig
# Look for "IPv4 Address" under WiFi adapter
```

**macOS:**
```bash
ipconfig getifaddr en0
```

**Linux:**
```bash
hostname -I | awk '{print $1}'
```

### Test HTTPS

```bash
# Should show certificate details (not error)
curl -v https://localhost:3002
```

### WebSocket over HTTPS

- HTTP → `ws://`
- HTTPS → `wss://`

Make sure to update WebSocket URL when using HTTPS!

---

**Next Steps:** Once HTTPS is set up, follow [TESTING.md](TESTING.md) to test on your phone.
