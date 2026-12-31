import { createApp } from './app';
import { config } from './config';
import { pool } from './db/pool';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`Service listening on port ${config.port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
