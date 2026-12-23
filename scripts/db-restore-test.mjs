// Proves a backup works: restores it into a throwaway database on this computer and counts what
// came back. A backup nobody has restored is a guess.
//   BACKUP_PASSPHRASE='...' npm run db:restore-test -- <file>
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const file = process.argv[2];
if (!file) throw new Error('Which backup file?');

const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

const throwaway = await MongoMemoryServer.create();
let failed = false;
try {
  const script = fileURLToPath(new URL('./db-restore.sh', import.meta.url));
  // Not spawnSync: that would stop this process from reading the throwaway database's log, and the
  // database freezes when its log has nowhere to go.
  const restore = spawn('bash', [script, file], {
    stdio: 'inherit',
    env: { ...process.env, RESTORE_URI: throwaway.getUri() },
  });
  const [status] = await once(restore, 'exit');
  if (status !== 0) throw new Error('The restore failed.');

  const { connection } = await mongoose.connect(throwaway.getUri());
  const { databases } = await connection.db.admin().listDatabases();
  const found = {};
  for (const { name } of databases.filter(
    ({ name }) => !['admin', 'config', 'local'].includes(name),
  )) {
    const database = connection.getClient().db(name);
    for (const { name: collection } of await database.listCollections().toArray())
      found[collection] = {
        records: await database.collection(collection).countDocuments(),
        indexes: (await database.collection(collection).indexes()).length,
      };
  }
  console.table(found);
  const empty = ['users', 'workspaces', 'projects', 'boards', 'tasks'].filter(
    (name) => !found[name]?.records,
  );
  if (empty.length) throw new Error(`Nothing came back for: ${empty.join(', ')}`);
  console.log('This backup can be restored.');
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  await mongoose.disconnect();
  await throwaway.stop();
}
process.exit(failed ? 1 : 0);
