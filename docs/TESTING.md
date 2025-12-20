# Testing Guide: Phone Controller → Phaser Game

This guide provides step-by-step instructions for testing the phone controller system on real devices.

## Prerequisites

- ✅ All dependencies installed (`npm install`)
- ✅ Servers running (`npm run dev`)
- ✅ Laptop and phone on **same WiFi network**
- ✅ HTTPS enabled (see [HTTPS.md](HTTPS.md))

---

## Test 1: Desktop-Only Test (No Phone)

**Goal:** Verify game works with keyboard controls

### Steps

1. Open `http://localhost:3003` in browser
2. Note the room code displayed (e.g., `ABC123`)
3. Use keyboard to control:
   - **Arrow Keys** or **WASD**: Move character
   - **Space**: Jump

### Expected Results

- ✅ Character moves left/right smoothly
- ✅ Character jumps when space pressed
- ✅ Character collides with platforms
- ✅ Debug info shows player position

### Troubleshooting

- **Game not loading:** Check console for errors, verify Phaser installed
- **No keyboard response:** Click on game canvas first

---

## Test 2: WebSocket Connection (Desktop)

**Goal:** Verify WebSocket server is working

### Steps

1. Open browser console (F12)
2. Run this code:
   ```javascript
   const ws = new WebSocket('ws://localhost:3001');
   ws.onopen = () => {
     console.log('Connected!');
     ws.send(JSON.stringify({ t: 'hello', role: 'game', room: 'TEST' }));
   };
   ws.onmessage = (e) => console.log('Received:', e.data);
   ```

### Expected Results

- ✅ Console shows "Connected!"
- ✅ No WebSocket errors

### Troubleshooting

- **Connection refused:** Ensure server is running (`npm run dev:server`)
- **Port in use:** Change PORT in `apps/server/src/index.ts`

---

## Test 3: Controller on Desktop (HTTP)

**Goal:** Test controller UI on laptop before trying phone

### Steps

1. Open `http://localhost:3002?room=TEST` in browser
2. Click **"Enable Sensors"**
3. Click **"Calibrate"**
4. Observe debug panel

### Expected Results

- ✅ Room shows "TEST"
- ✅ Status shows "🟢 Connected"
- ✅ Debug panel shows sensor values (may be 0 on desktop)
- ✅ WebSocket connected

### Troubleshooting

- **Status shows disconnected:** Check server logs for errors
- **Sensors not available:** Normal on desktop (no gyroscope)

---

## Test 4: Controller on Phone (HTTPS Required)

**Goal:** Connect phone as controller to laptop game

### Prerequisites

- ✅ HTTPS enabled (mkcert or tunnel)
- ✅ Phone and laptop on same WiFi
- ✅ Know your laptop's local IP (e.g., `192.168.1.100`)

### Find Your Laptop IP

**Windows:**
```powershell
ipconfig
# Look for "IPv4 Address" under your WiFi adapter
```

**macOS/Linux:**
```bash
ifconfig | grep "inet "
```

### Steps

1. **On laptop:** Open `http://localhost:3003`
   - Note the room code (e.g., `ABC123`)
   - Note the controller URL shown

2. **On phone:** Open Safari (iOS) or Chrome (Android)
   - Navigate to: `https://<laptop-ip>:3002?room=ABC123`
   - Example: `https://192.168.1.100:3002?room=ABC123`

3. **On phone:** Tap **"Enable Sensors"**
   - iOS: Popup will ask for permission → Tap **"Allow"**
   - Android: May grant automatically

4. **On phone:** Tap **"Calibrate"**
   - Hold phone in comfortable neutral position

5. **On phone:** Tilt left/right
   - Watch debug panel: `Stick X` should change

6. **On laptop game:** Character should move!

### Expected Results

- ✅ Phone shows "🟢 Connected"
- ✅ Game shows "Controller: 🟢 Connected"
- ✅ Tilting phone left → character moves left
- ✅ Tilting phone right → character moves right
- ✅ Stick X values range from -1.0 to 1.0
- ✅ Character moves smoothly

### Troubleshooting

#### "Cannot connect to server"

- **Check URL:** Must use laptop IP, not `localhost`
- **Check HTTPS:** iOS/Android require HTTPS for sensors
- **Check firewall:** Allow ports 3001-3003
- **Check WiFi:** Both devices on same network
- **Try laptop IP:** Run `ipconfig` or `ifconfig`

#### "Motion & Orientation access denied"

- **iOS:** Settings → Safari → Motion & Orientation Access → ON
- **Try again:** Reload page and tap "Enable Sensors" again
- **HTTPS required:** HTTP won't prompt for permissions

#### Phone connects but no movement

- **Check calibration:** Tap "Calibrate" button
- **Check debug panel:** Verify `Stick X` changes when tilting
- **Check game console:** Open game browser console for errors
- **Check room code:** Must match between phone and game

#### Tilt direction inverted

- **Expected:** This is normal! Adjust in code if needed
- **Quick fix:** In `controller/src/App.tsx`, change sign of `x` calculation

---

## Test 5: Jump Gesture

**Goal:** Test accelerometer-based jump detection

### Steps

1. With phone connected and calibrated
2. Hold phone flat (screen facing up)
3. Quickly move phone upward (~20cm)
4. Character should jump

### Expected Results

- ✅ Rapid upward movement triggers jump
- ✅ Cooldown prevents double-jumps (500ms)
- ✅ Manual "JUMP" button always works

### Troubleshooting

#### Jump too sensitive

- In `apps/controller/src/App.tsx`:
  ```typescript
  if (magnitude > 15 && ...) // Increase threshold (e.g., 20)
  ```

#### Jump not triggering

- **Use manual button:** Tap "JUMP" button as fallback
- **Check acceleration:** Debug panel shows `Accel X/Y/Z`
- **Try harder shake:** Need ~15 m/s² acceleration
- **Check cooldown:** Wait 500ms between jumps

---

## Test 6: Room Isolation

**Goal:** Verify rooms prevent cross-talk

### Steps

1. **On laptop:** Open game with room `ROOM1`
2. **On phone 1:** Connect to `ROOM1`
3. **On phone 2:** Connect to `ROOM2`
4. Tilt phone 2 → Game should NOT respond

### Expected Results

- ✅ Only phone 1 controls the game
- ✅ Phone 2 connects but doesn't affect game
- ✅ Different rooms are isolated

---

## Test 7: Latency Test

**Goal:** Measure controller → game latency

### Steps

1. Connect phone to game
2. Quickly tilt phone left and right
3. Observe game character response

### Expected Results

- ✅ Latency <100ms (barely noticeable)
- ✅ Movement feels responsive

### Measuring Latency

Add to game scene:
```typescript
onStick: (x, y) => {
  const now = Date.now();
  const latency = now - lastMessageTime;
  console.log('Latency:', latency, 'ms');
}
```

### Troubleshooting

- **High latency (>200ms):**
  - Use 5GHz WiFi
  - Reduce controller send rate
  - Check for WiFi interference

---

## Test 8: Reconnection

**Goal:** Test robustness to disconnections

### Steps

1. Connect phone to game
2. On phone: Turn on airplane mode for 5 seconds
3. Turn off airplane mode
4. Reload controller page

### Expected Results

- ✅ Game shows "Controller: 🔴 Disconnected"
- ✅ After reload, reconnects automatically
- ✅ Game shows "Controller: 🟢 Connected"

---

## Platform-Specific Notes

### iOS (iPhone/iPad)

- ✅ **Works on:** Safari 13+
- ⚠️ **Requires:** HTTPS (mandatory)
- ⚠️ **Requires:** Manual permission grant
- ❌ **Simulator:** Sensors don't work (need real device)

**Permission Flow:**
1. Tap "Enable Sensors"
2. Popup: "Allow [site] to access motion and orientation?"
3. Tap "Allow"

### Android

- ✅ **Works on:** Chrome 67+, Firefox, Edge
- ⚠️ **Requires:** HTTPS (recommended)
- ✅ **Auto-permission:** Often granted automatically
- ⚠️ **Emulator:** Sensors work but may be unreliable

---

## Common Issues

### Issue: "Sensors not available"

**Solution:**
- Use real device (not simulator/emulator)
- Ensure HTTPS enabled
- Check browser compatibility

### Issue: Character drifts (moves without input)

**Solution:**
- Tap "Calibrate" button
- Increase deadzone in `App.tsx`:
  ```typescript
  const DEADZONE = 10; // Increase from 5
  ```

### Issue: Movement too fast/slow

**Solution:**
- Adjust MAX_TILT in `App.tsx`:
  ```typescript
  const MAX_TILT = 40; // Increase for less sensitivity
  ```
- Adjust player speed in `game/src/scene.ts`:
  ```typescript
  velocityX = this.stickX * 150; // Decrease from 200
  ```

---

## Performance Benchmarks

| Metric | Target | Acceptable | Poor |
|--------|--------|------------|------|
| Latency | <50ms | 50-100ms | >200ms |
| Send Rate | 60 Hz | 30 Hz | <20 Hz |
| Packet Loss | 0% | <1% | >5% |

---

## Reporting Issues

When reporting issues, include:

1. **Device:** iPhone 14 / Samsung Galaxy S21 / etc.
2. **OS:** iOS 17 / Android 13 / etc.
3. **Browser:** Safari / Chrome / Firefox
4. **Error:** Console logs, screenshots
5. **Steps:** How to reproduce

---

## Next Steps

After all tests pass:

- ✅ Try different tilt sensitivities
- ✅ Experiment with jump threshold
- ✅ Test on multiple phone models
- ✅ Add visual feedback (tilt indicator)
- ✅ Implement haptic feedback

---

**Happy Testing!** 🧪📱🎮
