import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import react from '@vitejs/plugin-react';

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
  plugins: [
    react(),
    {
      name: 'route-rewrite',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url) return next();
          if (req.url === '/game') req.url = '/game.html';
          if (req.url === '/controller') req.url = '/controller.html';
          next();
        });
      }
    }
  ],
  server: {
    port: 3003,
    host: true,
    https: httpsOptions,
    allowedHosts: [
      '.trycloudflare.com', // Allow Cloudflare Tunnel
      '.ngrok.io',          // Allow ngrok
      '.localhost',         // Allow localhost variants
      '.serveousercontent.com' // Allow Serveo
    ],
    // Rewrite friendly paths to their HTML entries (dev server)
    watch: {
      ignored: ['**/dist/**', '**/node_modules/**']
    },
  },
  build: {
    rollupOptions: {
      input: {
        game: path.resolve(__dirname, 'game.html'),
        controller: path.resolve(__dirname, 'controller.html'),
      },
    },
  },
});
