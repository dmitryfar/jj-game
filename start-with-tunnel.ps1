# Start with Cloudflare Tunnel
# This script starts the controller with Cloudflare tunnel and sets up the environment

Write-Host "[*] Starting Phone Controller with Cloudflare Tunnel..." -ForegroundColor Cyan
Write-Host ""

# Check if cloudflared is installed
if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host "[X] cloudflared not found!" -ForegroundColor Red
    Write-Host "Install it with: npm install -g cloudflared" -ForegroundColor Yellow
    exit 1
}

# Start controller in background
Write-Host "[+] Starting controller on port 3002..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; npm run dev:controller"

# Wait for controller to start
Write-Host "[*] Waiting for controller to start..." -ForegroundColor Yellow
Start-Sleep -Seconds 5

# Start Cloudflare tunnel
Write-Host "[+] Creating Cloudflare Tunnel..." -ForegroundColor Green
Write-Host ""
Write-Host "=" * 80 -ForegroundColor Cyan
Write-Host "IMPORTANT: Copy the https://...trycloudflare.com URL and use it below!" -ForegroundColor Yellow
Write-Host "=" * 80 -ForegroundColor Cyan
Write-Host ""

# Run tunnel (blocking)
cloudflared tunnel --url http://localhost:3002

Write-Host ""
Write-Host "[+] Tunnel stopped" -ForegroundColor Green
