import fs from 'fs';
import path from 'path';
import type { PoolClient } from 'pg';
import { pool } from './pool';

async function ensureMigrationsTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function isApplied(client: PoolClient, name: string): Promise<boolean> {
  const { rows } = await client.query(
    'SELECT 1 FROM schema_migrations WHERE name = $1',
    [name],
  );
  return rows.length > 0;
}

async function migrate(): Promise<void> {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const dir = path.join(__dirname, '../../migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (await isApplied(client, file)) {
        console.log(`Skipped (already applied): ${file}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(dir, file), 'utf-8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`Applied: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
