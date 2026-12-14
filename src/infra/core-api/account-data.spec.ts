import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadEnv, type Env } from '../../config/env';
import { AppError } from '../../domain/errors';
import { HttpAccountData } from './account-data';

const TOKEN = ['purge', 'unit', 'only'].join('-').repeat(3);
const USER = '11111111-1111-4111-8111-111111111111';

describe('purge des données API-CORE (HttpAccountData)', () => {
  let server: Server;
  let url: string;
  let seen: IncomingMessage[];
  let reply: { status: number; body?: unknown };

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push(req);
      if (reply.body === undefined) res.writeHead(reply.status).end();
      else
        res
          .writeHead(reply.status, { 'content-type': 'application/problem+json' })
          .end(JSON.stringify(reply.body));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/internal/`;
  });
  beforeEach(() => {
    seen = [];
    reply = { status: 204 };
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const client = (overrides: Partial<Env> = {}) =>
    new HttpAccountData({
      ...loadEnv({ DATABASE_URL: 'postgresql://x@localhost/db', EMAIL_TOKEN_SECRET: 'x'.repeat(32) }),
      API_CORE_INTERNAL_URL: url.replace(/\/+$/, ''),
      ACCOUNT_PURGE_TOKEN: TOKEN,
      ...overrides,
    });

  const failure = async (promise: Promise<unknown>) => {
    const error = await promise.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  };

  it('DELETE /internal/owners/{id}, jeton en Bearer, X-Request-Id transmis', async () => {
    await client().purge(USER, 'req-1');
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe('DELETE');
    expect(seen[0].url).toBe(`/internal/owners/${USER}`);
    expect(seen[0].headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(seen[0].headers['x-request-id']).toBe('req-1');
  });

  it('409 CHIEF_TRANSFER_REQUIRED relayé avec son detail', async () => {
    reply = { status: 409, body: { status: 409, code: 'CHIEF_TRANSFER_REQUIRED', detail: 'Nala, Oslo' } };
    const e = await failure(client().purge(USER));
    expect(e).toMatchObject({ status: 409, code: 'CHIEF_TRANSFER_REQUIRED', detail: 'Nala, Oslo' });
  });

  it.each([
    [401, { status: 401, code: 'UNAUTHORIZED' }],
    [409, { status: 409, code: 'AUTRE_CHOSE' }],
    [500, undefined],
    [503, { status: 503 }],
    [200, { ok: true }],
  ])('HTTP %i : 503 ACCOUNT_DELETION_UNAVAILABLE', async (status, body) => {
    reply = { status, body };
    expect(await failure(client().purge(USER))).toMatchObject({
      status: 503,
      code: 'ACCOUNT_DELETION_UNAVAILABLE',
    });
  });

  it('API-CORE injoignable : 503', async () => {
    const down = client({ API_CORE_INTERNAL_URL: 'http://127.0.0.1:1/internal' });
    expect(await failure(down.purge(USER))).toMatchObject({ status: 503 });
  });

  it('jeton non configuré : 503 sans appeler l’API-CORE', async () => {
    expect(await failure(client({ ACCOUNT_PURGE_TOKEN: undefined }).purge(USER))).toMatchObject({
      status: 503,
      code: 'ACCOUNT_DELETION_UNAVAILABLE',
    });
    expect(seen).toHaveLength(0);
  });
});
