// cPanel / Phusion Passenger CommonJS startup wrapper for ROBEMA MFUMO
// Set "Application startup file" in cPanel -> Setup Node.js App to: server-start.cjs
// Select Node.js version: 22.24.0 (or 20.20.2) and Application mode: Production

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

import('./api/index.mjs').catch((err) => {
  console.error('ROBEMA MFUMO startup failed:', err);
  process.exit(1);
});
