import fastifyCookie from '@fastify/cookie';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AppModule } from '../src/app.module';
import { DB } from '../src/db';
import * as schema from '../src/db/schema';
import { MetadataService } from '../src/modules/metadata/metadata.service';
import { SINGLE_USER_SETTING_KEY, SINGLE_USER_USERNAME } from '../src/modules/auth/single-user/single-user.constants';
import { makeMetadataNoopMock } from './e2e/app-harness';

type Db = NodePgDatabase<typeof schema>;

const PASSWORD = 'ilk-uzun-parola';
const OTHER_PASSWORD = 'ikinci-uzun-parola';
const LOCAL_HEADERS = { host: 'localhost:3000' };

let app: NestFastifyApplication | null = null;

async function start(env: { singleUser: boolean; password?: string }): Promise<NestFastifyApplication> {
  await stop();
  process.env.SINGLE_USER = String(env.singleUser);
  if (env.password) process.env.SINGLE_USER_PASSWORD = env.password;
  else delete process.env.SINGLE_USER_PASSWORD;

  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MetadataService)
    .useValue(makeMetadataNoopMock())
    .compile();
  const created = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app = created;
  created.setGlobalPrefix('api/v1');
  created.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await created.register(fastifyCookie as never);
  await created.init();
  await created.getHttpAdapter().getInstance().ready();
  return created;
}

async function stop(): Promise<void> {
  const running = app;
  app = null;
  await running?.close();
}

function db(): Db {
  return app!.get<Db>(DB);
}

function login(password: string, username = SINGLE_USER_USERNAME) {
  return app!.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { username, password } });
}

function openSession(headers: Record<string, string> = LOCAL_HEADERS) {
  return app!.inject({ method: 'POST', url: '/api/v1/auth/single-user/session', headers, payload: {} });
}

function me(accessToken: string) {
  return app!.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${accessToken}` } });
}

function refresh(refreshToken: string) {
  return app!.inject({ method: 'POST', url: '/api/v1/auth/refresh', cookies: { refresh_token: refreshToken } });
}

function refreshTokenOf(response: Awaited<ReturnType<typeof login>>): string {
  return response.cookies.find((cookie) => cookie.name === 'refresh_token')!.value;
}

// The tests build on each other: one install that is started again with different settings.
describe('Single user (e2e)', () => {
  const originalEnv = { SINGLE_USER: process.env.SINGLE_USER, SINGLE_USER_PASSWORD: process.env.SINGLE_USER_PASSWORD };

  afterAll(async () => {
    await stop();
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('creates nothing and has no session route while it is off', async () => {
    await start({ singleUser: false });
    expect(await db().$count(schema.users)).toBe(0);
    expect((await openSession()).statusCode).toBe(404);
    const options = (await app!.inject({ method: 'GET', url: '/api/v1/auth/login-options' })).json();
    expect(options.singleUser).toBeUndefined();
  });

  it('creates one owner and opens only with the password', async () => {
    await start({ singleUser: true, password: PASSWORD });

    const status = (await app!.inject({ method: 'GET', url: '/api/v1/auth/setup-status' })).json();
    expect(status.needsSetup).toBe(false);
    const options = (await app!.inject({ method: 'GET', url: '/api/v1/auth/login-options' })).json();
    expect(options.singleUser).toEqual({ username: SINGLE_USER_USERNAME, passwordRequired: true });

    expect((await openSession()).statusCode).toBe(403);
    expect((await login('yanlis-parola')).statusCode).toBe(401);
    const session = await login(PASSWORD);
    expect(session.statusCode).toBe(200);
    expect(session.json().user).toMatchObject({ username: SINGLE_USER_USERNAME, isSuperuser: true, isDefaultPassword: false });
  });

  it('refuses a second setup, registration and password changes', async () => {
    const account = { username: 'baska', name: 'Baska', email: 'baska@example.com', password: 'BaskaParola123' };
    expect((await app!.inject({ method: 'POST', url: '/api/v1/auth/setup', payload: account })).statusCode).toBe(409);
    expect((await app!.inject({ method: 'POST', url: '/api/v1/auth/register', payload: account })).statusCode).toBe(403);
    expect((await app!.inject({ method: 'POST', url: '/api/v1/auth/forgot-password', payload: { email: account.email } })).statusCode).toBe(403);
    expect(await db().$count(schema.users)).toBe(1);
  });

  it('keeps sessions across a restart and ends them all when the password changes', async () => {
    const before = await login(PASSWORD);
    await start({ singleUser: true, password: PASSWORD });
    const renewed = await refresh(refreshTokenOf(before));
    expect(renewed.statusCode).toBe(200);

    await start({ singleUser: true, password: OTHER_PASSWORD });
    expect((await me(renewed.json().accessToken)).statusCode).toBe(401);
    expect((await refresh(refreshTokenOf(renewed))).statusCode).toBe(401);
    expect((await login(PASSWORD)).statusCode).toBe(401);
    expect((await login(OTHER_PASSWORD)).statusCode).toBe(200);
    expect(await db().$count(schema.users)).toBe(1);
  });

  it('opens directly without a password, only for a direct local request', async () => {
    const remote = await login(OTHER_PASSWORD);
    await start({ singleUser: true });

    expect((await me(remote.json().accessToken)).statusCode).toBe(401);
    expect((await login(OTHER_PASSWORD)).statusCode).toBe(401);

    for (const headers of [
      { host: 'sahife.example.com' },
      { host: '192.168.1.20:3000' },
      { ...LOCAL_HEADERS, 'x-forwarded-for': '127.0.0.1' },
      { ...LOCAL_HEADERS, forwarded: 'for=127.0.0.1' },
      { ...LOCAL_HEADERS, origin: 'https://evil.example' },
    ]) {
      expect((await openSession(headers as Record<string, string>)).statusCode).toBe(403);
    }

    const session = await openSession();
    expect(session.statusCode).toBe(200);
    expect((await me(session.json().accessToken)).json().username).toBe(SINGLE_USER_USERNAME);
  });

  it('ends the passwordless sessions once a password is set', async () => {
    const open = await openSession();
    await start({ singleUser: true, password: PASSWORD });
    expect((await me(open.json().accessToken)).statusCode).toBe(401);
    expect((await refresh(refreshTokenOf(open))).statusCode).toBe(401);
  });

  it('leaves an ordinary account behind when it is turned off', async () => {
    await start({ singleUser: false });
    expect((await login(PASSWORD)).statusCode).toBe(200);
    expect((await openSession()).statusCode).toBe(404);
  });

  it('refuses to start on an install that already has its own accounts, and changes nothing', async () => {
    await db().delete(schema.appSettings).where(eq(schema.appSettings.key, SINGLE_USER_SETTING_KEY));
    const [before] = await db().select().from(schema.users);

    await expect(start({ singleUser: true, password: OTHER_PASSWORD })).rejects.toThrow(/already has accounts/);

    await start({ singleUser: false });
    expect(await db().select().from(schema.users)).toEqual([before]);
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });
});
