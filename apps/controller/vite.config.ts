import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

const certPath = path.resolve(__dirname, '../../certs/cert.pem');
const keyPath = path.resolve(__dirname, '../../certs/key.pem');

const httpsOptions =
  fs.existsSync(certPath) && fs.existsSync(keyPath)
    ? {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      }
    : undefined;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3002,
    host: true, // Allow network access
    https: httpsOptions,
    allowedHosts: [
      '.trycloudflare.com', // Allow Cloudflare Tunnel
      '.ngrok.io',          // Allow ngrok
      '.localhost',         // Allow localhost variants
      '.serveousercontent.com', // Allow Serveo
      '.serveo.net'  // Allow Serveo
    ],
  },
});
