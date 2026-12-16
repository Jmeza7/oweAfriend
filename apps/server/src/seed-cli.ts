// `npm run seed`: borra la base de datos local y la rellena con los datos de ejemplo.
import { rmSync } from 'node:fs';
import { DEFAULT_DB_PATH } from './config';
import { openDb } from './db';
import { createRepo } from './repo';
import { seed } from './seed';

const path = process.env.DB_PATH ?? DEFAULT_DB_PATH;
for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
const db = openDb(path);
seed(createRepo(db));
db.close();
console.log(`Base de datos de ejemplo creada en ${path}`);
