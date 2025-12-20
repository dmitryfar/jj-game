/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WS_URL?: string;
  readonly VITE_WS_HOST?: string;
  readonly VITE_WS_PORT?: string;
  readonly VITE_TUNNEL_SERVER_WS_PORT?: string; // Tunnel server WS port
  readonly VITE_TUNNEL_SERVER_WS_HOST?: string; // Tunnel server WS host
  readonly VITE_CONTROLLER_URL?: string; // Cloudflare Tunnel URL for controller
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
