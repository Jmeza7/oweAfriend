import { fileURLToPath } from 'node:url';

export const DEFAULT_DB_PATH = fileURLToPath(new URL('../data/oweafriend.db', import.meta.url));
export const PORT = Number(process.env.API_PORT ?? 3001);
export const HOST = process.env.API_HOST ?? '127.0.0.1';
