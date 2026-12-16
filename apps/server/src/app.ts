import { BalanceError, MoneyError, SettleError, SPLIT_TYPES, SplitError } from '@oweafriend/core';
import Fastify, { type FastifyInstance } from 'fastify';
import { type Db, openDb } from './db';
import { createRepo, NotFoundError, type Repo, ValidationError } from './repo';
import type { CreateExpenseBody, CreateGroupBody, CreatePaymentBody } from './types';

export interface AppOptions {
  /** Ruta del fichero SQLite, o ':memory:'. */
  dbPath?: string;
  /** Base de datos ya abierta (tiene prioridad sobre dbPath). */
  db?: Db;
  logger?: boolean;
}

const idParams = {
  type: 'object',
  properties: { groupId: { type: 'string' } },
  required: ['groupId'],
} as const;

const cents = { type: 'integer', minimum: 1 } as const;
const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } as const;

const createGroupSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'members'],
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    members: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'string', minLength: 1, maxLength: 60 } },
  },
} as const;

const createExpenseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['description', 'amountCents', 'paidBy', 'split'],
  properties: {
    description: { type: 'string', minLength: 1, maxLength: 200 },
    amountCents: cents,
    paidBy: { type: 'string' },
    date,
    split: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'parts'],
      properties: {
        type: { type: 'string', enum: [...SPLIT_TYPES] },
        parts: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['memberId'],
            properties: { memberId: { type: 'string' }, value: { type: 'number' } },
          },
        },
      },
    },
  },
} as const;

const createPaymentSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['fromId', 'toId', 'amountCents'],
  properties: { fromId: { type: 'string' }, toId: { type: 'string' }, amountCents: cents, date },
} as const;

export function buildApp(options: AppOptions = {}): { app: FastifyInstance; repo: Repo; db: Db } {
  const db = options.db ?? openDb(options.dbPath ?? ':memory:');
  const repo = createRepo(db);
  const app = Fastify({ logger: options.logger ?? false });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof NotFoundError) {
      return reply.status(404).send({ error: 'NotFound', message: error.message });
    }
    if (
      error instanceof ValidationError ||
      error instanceof SplitError ||
      error instanceof MoneyError ||
      error instanceof BalanceError
    ) {
      return reply.status(400).send({ error: 'ValidationError', message: error.message });
    }
    const err = error as { validation?: unknown; statusCode?: number; message: string };
    if (err.validation) {
      return reply.status(400).send({ error: 'ValidationError', message: `Petición no válida: ${err.message}` });
    }
    if (error instanceof SettleError) app.log.error(error, 'Balances descuadrados');
    else app.log.error(error);
    return reply
      .status(err.statusCode && err.statusCode >= 400 ? err.statusCode : 500)
      .send({ error: 'InternalError', message: 'Error interno del servidor.' });
  });

  app.addHook('onClose', () => {
    if (!options.db) db.close();
  });

  app.get('/api/health', () => ({ ok: true }));

  app.get('/api/groups', () => repo.listGroups());

  app.post<{ Body: CreateGroupBody }>('/api/groups', { schema: { body: createGroupSchema } }, (req, reply) =>
    reply.status(201).send(repo.createGroup(req.body)),
  );

  app.get<{ Params: { groupId: string } }>('/api/groups/:groupId', { schema: { params: idParams } }, (req) =>
    repo.getGroup(req.params.groupId),
  );

  app.delete<{ Params: { groupId: string } }>('/api/groups/:groupId', { schema: { params: idParams } }, (req, reply) => {
    repo.deleteGroup(req.params.groupId);
    return reply.status(204).send();
  });

  app.post<{ Params: { groupId: string }; Body: { name: string } }>(
    '/api/groups/:groupId/members',
    {
      schema: {
        params: idParams,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: { name: { type: 'string', minLength: 1, maxLength: 60 } },
        },
      },
    },
    (req, reply) => reply.status(201).send(repo.addMember(req.params.groupId, req.body.name)),
  );

  app.post<{ Params: { groupId: string }; Body: CreateExpenseBody }>(
    '/api/groups/:groupId/expenses',
    { schema: { params: idParams, body: createExpenseSchema } },
    (req, reply) => reply.status(201).send(repo.addExpense(req.params.groupId, req.body)),
  );

  app.delete<{ Params: { groupId: string; expenseId: string } }>(
    '/api/groups/:groupId/expenses/:expenseId',
    (req, reply) => {
      repo.deleteExpense(req.params.groupId, req.params.expenseId);
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { groupId: string }; Body: CreatePaymentBody }>(
    '/api/groups/:groupId/payments',
    { schema: { params: idParams, body: createPaymentSchema } },
    (req, reply) => reply.status(201).send(repo.addPayment(req.params.groupId, req.body)),
  );

  app.delete<{ Params: { groupId: string; paymentId: string } }>(
    '/api/groups/:groupId/payments/:paymentId',
    (req, reply) => {
      repo.deletePayment(req.params.groupId, req.params.paymentId);
      return reply.status(204).send();
    },
  );

  app.get<{ Params: { groupId: string } }>('/api/groups/:groupId/balances', { schema: { params: idParams } }, (req) =>
    repo.getBalances(req.params.groupId),
  );

  return { app, repo, db };
}
