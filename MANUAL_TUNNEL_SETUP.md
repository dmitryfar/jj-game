# Ручная настройка Cloudflare Tunnel URL

Если скрипт `start-all.ps1` не смог автоматически извлечь URL от Cloudflare Tunnel, выполните следующие шаги:

## Важно: Нужны ДВА туннеля!

1. **Туннель для Controller** (порт 3002) - для открытия контроллера на телефоне
2. **Туннель для WebSocket** (порт 3001) - для связи контроллера с сервером

## Способ 1: Обновить .env файлы вручную

1. **Запустите контроллер:**
   ```powershell
   npm run dev:controller
   ```

2. **Запустите первый туннель (для контроллера):**
   ```powershell
   cloudflared tunnel --url http://localhost:3002
   ```
   
   Скопируйте URL (например: `https://abc-xyz.trycloudflare.com`)

3. **Запустите WebSocket сервер:**
   ```powershell
   npm run dev:server
   ```

4. **Запустите второй туннель (для WebSocket):**
   ```powershell
   cloudflared tunnel --url http://localhost:3001
   ```
   
   Скопируйте URL (например: `https://def-uvw.trycloudflare.com`)

5. **Создайте .env файлы:**

   `apps/game/.env`:
   ```
   VITE_CONTROLLER_URL=https://abc-xyz.trycloudflare.com
   ```
   
   `apps/controller/.env`:
   ```
   VITE_WS_URL=wss://def-uvw.trycloudflare.com
   ```
   
   **Важно**: Для WebSocket используйте `wss://` (не `https://`)!

6. **Запустите игру:**
   ```powershell
   npm run dev:game
   ```

7. **Откройте игру** `http://localhost:3003` - QR код теперь будет вести на правильный URL!

## Проверка подключения

После настройки:
1. Откройте контроллер на телефоне через туннель
2. Статус должен показывать "Connected" (зеленый)
3. В консоли браузера на телефоне должно быть: `[WS] Connected`

Если статус "Disconnected":
- Проверьте, что WebSocket сервер запущен (`npm run dev:server`)
- Проверьте, что второй туннель работает (для порта 3001)
- Проверьте URL в `apps/controller/.env` - должен начинаться с `wss://`

## Примечание

**Каждый раз** при перезапуске `cloudflared` генерируются **новые URL**, поэтому .env файлы нужно обновлять заново. Скрипт `start-all.ps1` делает это автоматически.
