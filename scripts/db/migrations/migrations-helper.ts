import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import DatabaseManager from '../../../api/config/database/database-manager';
export type ResourcePath = 'tables' | 'seed'

export function getMigrationsDir(resourcePath: ResourcePath = 'tables') {
  return path.resolve(process.cwd(), `scripts/db/migrations/${resourcePath}`);
}

export async function ensureMigrationsTable(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
};

export async function getAppliedMigrations(pool: Pool) {
  const result = await pool.query('SELECT filename FROM schema_migrations ORDER BY filename ASC;');
  return new Set(result.rows.map(row => row.filename));
};

export async function readMigrationFiles(migrationsDir: string) {
  const entries = await fs.readdir(migrationsDir);
  return entries
    .filter(entry => entry.endsWith('.sql'))
    .sort();
};

export async function applyMigration(pool: Pool, filename: string, sql: string) {
  process.stdout.write(`Applying ${filename}... `);
  try {
    await pool.query('BEGIN');
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations (filename) VALUES ($1);', [filename]);
    await pool.query('COMMIT');
    console.log('done');
  } catch (error) {
    await pool.query('ROLLBACK');
    console.error('failed');
    throw error;
  }
};

export async function showStatus(files: string[], applied: Set<string>) {
  console.log('Migration status:');
  for (const file of files) {
    const status = applied.has(file) ? '✓ applied' : '✗ pending';
    console.log(`- ${file} ${status}`);
  }
};

export async function getPostgresPool(): Promise<Pool> {
  const databaseManager = new DatabaseManager();
  await databaseManager.connectPostgres();
  const pool = databaseManager.getPostgresPool();
  if (pool === null) {
    throw new Error('PostgreSQL pool has not been initialized.');
  }
  return pool;
}

export async function setupResource(pool: Pool, resourcePath: ResourcePath) {
  try {
    await ensureMigrationsTable(pool);
    const migrationsDir = getMigrationsDir(resourcePath);
    const files = await readMigrationFiles(migrationsDir);
    const appliedMigrations = await getAppliedMigrations(pool);
    return { files, appliedMigrations, migrationsDir };
  } catch (error) {
    console.error(`Failed to setup ${resourcePath}.`);
    throw error;
  }
}

export async function createResource(pool: Pool, resourcePath: ResourcePath) {

  try {
    const { files, appliedMigrations, migrationsDir } = await setupResource(pool, resourcePath);
    for (const file of files) {
      if (appliedMigrations.has(file)) continue;
      const filePath = path.resolve(migrationsDir, file);
      const sql = await fs.readFile(filePath, 'utf-8');
      await applyMigration(pool, file, sql);
    }

    console.log(`${resourcePath} created successfully.`);
  } catch (error) {
    console.error(`Failed to create ${resourcePath}.`);
    throw error;
  } finally {
    await pool.end();
  }
}

export async function createTables(pool: Pool) {
  return createResource(pool, 'tables');
}

export async function createSeed(pool: Pool) {
  return createResource(pool, 'seed');

}

export async function getMigrationStatus(pool: Pool, resourcePath: ResourcePath) {
  const { files, appliedMigrations } = await setupResource(pool, resourcePath);
  return showStatus(files, appliedMigrations);
}
