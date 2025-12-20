# Complete Startup Script
# 1. Start Cloudflare tunnel for controller
# 2. Extract tunnel URL
# 3. Start all servers with tunnel URL
# 4. Display instructions

Write-Host "[*] Starting Phone Controller Game Setup" -ForegroundColor Cyan
Write-Host "=" * 80 -ForegroundColor Cyan
Write-Host ""

# Check dependencies
Write-Host "[*] Checking dependencies..." -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[X] Node.js not found!" -ForegroundColor Red
    exit 1
}

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host "[!] cloudflared not found! Installing..." -ForegroundColor Yellow
    npm install -g cloudflared
}

Write-Host "[+] Dependencies OK" -ForegroundColor Green
Write-Host ""

# Start controller
Write-Host "[1/5] Starting Controller..." -ForegroundColor Cyan
$controller = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; npm run dev:controller" -PassThru
Start-Sleep -Seconds 3

# Start Cloudflare tunnel
Write-Host "[2/5] Starting Cloudflare Tunnel..." -ForegroundColor Cyan
$tunnel = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; cloudflared tunnel --url http://localhost:3002" -PassThru

Write-Host ""
Write-Host "=" * 80 -ForegroundColor Yellow
Write-Host "WAITING FOR CLOUDFLARE TUNNEL..." -ForegroundColor Yellow
Write-Host "=" * 80 -ForegroundColor Yellow
Write-Host ""
Write-Host "Please wait 5-10 seconds for tunnel to start, then:" -ForegroundColor Cyan
Write-Host "1. Check the Cloudflare Tunnel window" -ForegroundColor White
Write-Host "2. Find the URL like: https://xxx-xxx-xxx.trycloudflare.com" -ForegroundColor White
Write-Host "3. Copy and paste it below" -ForegroundColor White
Write-Host ""

Start-Sleep -Seconds 8

Write-Host "Enter Cloudflare Tunnel URL (or press Enter to use localhost): " -ForegroundColor Green -NoNewline
$tunnelUrl = Read-Host

if ([string]::IsNullOrWhiteSpace($tunnelUrl)) {
    Write-Host "[!] No URL provided, using http://localhost:3002" -ForegroundColor Yellow
    $tunnelUrl = "http://localhost:3002"
} else {
    # Trim and validate
    $tunnelUrl = $tunnelUrl.Trim()
    if ($tunnelUrl -notmatch '^https?://') {
        $tunnelUrl = "https://$tunnelUrl"
    }
    Write-Host "[+] Using tunnel URL: $tunnelUrl" -ForegroundColor Green
}

Write-Host ""

# Start server
Write-Host "[3/5] Starting WebSocket Server..." -ForegroundColor Cyan
$server = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; npm run dev:server" -PassThru
Start-Sleep -Seconds 3

# Start Cloudflare tunnel for WebSocket server
Write-Host "[*] Creating second tunnel for WebSocket server..." -ForegroundColor Cyan
$wsTunnel = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; cloudflared tunnel --url http://localhost:3001" -PassThru

Write-Host ""
Write-Host "=" * 80 -ForegroundColor Yellow
Write-Host "WAITING FOR WEBSOCKET TUNNEL..." -ForegroundColor Yellow
Write-Host "=" * 80 -ForegroundColor Yellow
Write-Host ""
Write-Host "Please wait 5-10 seconds for tunnel to start, then:" -ForegroundColor Cyan
Write-Host "1. Check the SECOND Cloudflare Tunnel window (WebSocket server)" -ForegroundColor White
Write-Host "2. Find the URL like: https://yyy-yyy-yyy.trycloudflare.com" -ForegroundColor White
Write-Host "3. Copy and paste it below" -ForegroundColor White
Write-Host ""

Start-Sleep -Seconds 8

Write-Host "Enter WebSocket Tunnel URL (or press Enter to use ws://localhost:3001): " -ForegroundColor Green -NoNewline
$wsTunnelUrl = Read-Host

if ([string]::IsNullOrWhiteSpace($wsTunnelUrl)) {
    Write-Host "[!] No URL provided, using ws://localhost:3001" -ForegroundColor Yellow
    $wsTunnelUrl = "ws://localhost:3001"
} else {
    # Trim and validate
    $wsTunnelUrl = $wsTunnelUrl.Trim()
    if ($wsTunnelUrl -notmatch '^wss?://') {
        # Replace https with wss
        $wsTunnelUrl = $wsTunnelUrl -replace '^https://', 'wss://'
        $wsTunnelUrl = $wsTunnelUrl -replace '^http://', 'ws://'
        if ($wsTunnelUrl -notmatch '^wss?://') {
            $wsTunnelUrl = "wss://$wsTunnelUrl"
        }
    }
    Write-Host "[+] Using WebSocket URL: $wsTunnelUrl" -ForegroundColor Green
}

Write-Host ""

# Start game with tunnel URL
Write-Host "[4/5] Starting Game..." -ForegroundColor Cyan
Write-Host "[*] Setting controller URL to: $tunnelUrl" -ForegroundColor Yellow
$game = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; `$env:VITE_CONTROLLER_URL='$tunnelUrl'; npm run dev:game" -PassThru
Start-Sleep -Seconds 3

# Create .env files for future runs
Write-Host "[5/5] Creating .env files..." -ForegroundColor Cyan

# Game .env
$gameEnvContent = "VITE_CONTROLLER_URL=$tunnelUrl"
Set-Content -Path "$PSScriptRoot\apps\game\.env" -Value $gameEnvContent -Force

# Controller .env
$controllerEnvContent = "VITE_WS_URL=$wsTunnelUrl"
Set-Content -Path "$PSScriptRoot\apps\controller\.env" -Value $controllerEnvContent -Force

Write-Host "[+] .env files created" -ForegroundColor Green

Write-Host ""
Write-Host "=" * 80 -ForegroundColor Green
Write-Host "[+]Controller URL: $tunnelUrl" -ForegroundColor White
Write-Host "4. WebSocket URL: $wsTunnelUrl" -ForegroundColor White
Write-Host ""
Write-Host "[+] Happy Gaming!" -ForegroundColor Green
Write-Host ""
Write-Host "If connection fails, verify both tunnel URLs are correct" -ForegroundColor White
Write-Host "2. Scan the QR code on game page with your phone" -ForegroundColor White
Write-Host "3. The QR code points to: $tunnelUrl" -ForegroundColor White
Write-Host ""
Write-Host "[+] Happy Gaming!" -ForegroundColor Green
Write-Host ""
Write-Host "If QR code shows wrong URL, check Cloudflare Tunnel window" -ForegroundColor Yellow
Write-Host "and update apps\game\.env file manually" -ForegroundColor Yellow

# Keep script running
Write-Host ""
Write-Host "Press any key to stop all servers..." -ForegroundColor Yellow
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

# Cleanup
Write-Host ""
Write-Host "[!] Stopping servers..." -ForegroundColor Red
Stop-Process -Id $controller.Id -Force -ErrorAction SilentlyContinue
Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue
Stop-Process -Id $wsTunnel.Id -Force -ErrorAction SilentlyContinue
Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
Stop-Process -Id $game.Id -Force -ErrorAction SilentlyContinue

Write-Host "[+] All servers stopped" -ForegroundColor Green
