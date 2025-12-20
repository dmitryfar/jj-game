import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

export function getHTTPSOptions() {
  const certPath = resolve(process.cwd(), '../../certs/cert.pem');
  const keyPath = resolve(process.cwd(), '../../certs/key.pem');

  if (existsSync(certPath) && existsSync(keyPath)) {
    console.log('[HTTPS] Using HTTPS with local certificates');
    return {
      key: readFileSync(keyPath),
      cert: readFileSync(certPath),
    };
  }

  console.log('[HTTPS] Certificates not found, running in HTTP mode');
  console.log('[HTTPS] To enable HTTPS, see docs/HTTPS.md');
  return null;
}
