import { buildApp } from './app';
import { DEFAULT_DB_PATH, HOST, PORT } from './config';
import { seed } from './seed';

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
const { app, repo } = buildApp({ dbPath, logger: true });

// Primera ejecución: si no hay grupos, carga los datos de ejemplo.
if (repo.listGroups().length === 0) {
  seed(repo);
  app.log.info('Base de datos vacía: cargados los datos de ejemplo.');
}

try {
  await app.listen({ port: PORT, host: HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
