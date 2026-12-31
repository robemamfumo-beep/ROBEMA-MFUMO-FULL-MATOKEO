// cPanel Passenger startup file. The bundled ESM server starts listening
// using the PORT environment variable supplied by Passenger.
import('./api/index.mjs').catch((error) => {
  console.error('Failed to start ROBEMA MFUMO:', error);
  process.exit(1);
});
