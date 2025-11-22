import { createTables, createSeed, getMigrationStatus, getPostgresPool, ResourcePath } from './migrations-helper';

const pool = await getPostgresPool();

const actionCommand = process.argv[2];

const resourceCommand = process.argv[3];

if (actionCommand !== 'create' && actionCommand !== 'status') {
  console.error('Invalid action command. Use "create" or "status".');
  process.exit(1);
}

if (resourceCommand !== 'tables' && resourceCommand !== 'seed') {
  console.error('Invalid resource command. Use "tables" or "seed".');
  process.exit(1);
}

if (actionCommand === 'status') {
  await getMigrationStatus(pool, resourceCommand);
  process.exit(0);
}

if(actionCommand === 'create') {
  if (resourceCommand === 'tables') {
    await createTables(pool);
  } else if (resourceCommand === 'seed') {
    await createSeed(pool);
  }
  process.exit(0);
}


