import app from './app.js';
import { ensureDbReady, getDbMode } from './db.js';

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';

async function start() {
  try {
    await ensureDbReady();
    app.listen(PORT, HOST, () => {
      console.log(
        `Folio API server listening on http://localhost:${PORT} (db: ${getDbMode()})`
      );
    });
  } catch (err) {
    console.error('Failed to start Folio server:', err);
    process.exit(1);
  }
}

start();
