import { spawnSync } from 'child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

const SCRIPT = resolve(__dirname, '../../../sunucu/Sunucu-Kur.sh');

describe('sunucu/Sunucu-Kur.sh', () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'sunucu-kur-'));
    mkdirSync(join(directory, 'sunucu'));
    cpSync(SCRIPT, join(directory, 'sunucu/Sunucu-Kur.sh'));
    // A rented server: one public address, a home network, a VPN and Docker's own network.
    command('hostname', 'echo "203.0.113.7 192.168.1.20 100.101.102.103 172.17.0.1 "');
    command('getent', 'case "$2" in kutu.lan) echo "192.168.1.20 STREAM";; acik.lan) echo "203.0.113.7 STREAM";; esac');
  });

  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  function command(name: string, body: string) {
    mkdirSync(join(directory, 'bin'), { recursive: true });
    writeFileSync(join(directory, 'bin', name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  }

  function run(address: string, env: Record<string, string> = {}) {
    const result = spawnSync('sh', ['sunucu/Sunucu-Kur.sh', '--yalniz-ayar', address], {
      cwd: directory,
      encoding: 'utf8',
      env: { PATH: `${join(directory, 'bin')}:${process.env.PATH}`, ...env },
    });
    const envFile = join(directory, '.env');
    const settings = existsSync(envFile) ? parse(readFileSync(envFile, 'utf8')) : null;
    return { ...result, settings };
  }

  function parse(content: string): Record<string, string> {
    const lines = content.split('\n').filter((line) => line && !line.startsWith('#'));
    return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  }

  it('opens a home network address over http with a generated password', () => {
    const { status, stdout, settings } = run('192.168.1.20');
    expect(status).toBe(0);
    expect(settings).toMatchObject({
      SINGLE_USER: 'true',
      APP_URL: 'http://192.168.1.20:3000',
      APP_PORT: '127.0.0.1:3000',
      SAHIFE_AG_ADRESI: '192.168.1.20',
      SAHIFE_AG_PORTU: '3000',
      COMPOSE_FILE: 'docker-compose.yml:sunucu/compose.yaml:sunucu/compose.ag.yaml',
      BOOKS_HOST_PATH: './books',
    });
    expect(settings!.SINGLE_USER_PASSWORD).toMatch(/^[a-z2-9]{20}$/);
    expect(settings!.JWT_SECRET).toMatch(/^[0-9a-f]{64}$/);
    expect(settings!.JWT_SECRET).not.toBe(settings!.POSTGRES_PASSWORD);
    expect(stdout).toContain(settings!.SINGLE_USER_PASSWORD);
    expect(statSync(join(directory, '.env')).mode & 0o777).toBe(0o600);
  });

  it.each([
    ['100.101.102.103', '100.101.102.103'],
    ['kutu.ornek.ts.net', '100.101.102.103'],
    ['kutu.lan', '192.168.1.20'],
  ])('listens for %s only on %s, never on the public address', (address, listen) => {
    const { settings } = run(address);
    expect(settings).toMatchObject({ APP_URL: `http://${address}:3000`, APP_PORT: '127.0.0.1:3000', SAHIFE_AG_ADRESI: listen });
  });

  it.each(['192.168.1.99', 'acik.lan', 'bilinmeyen.lan'])('refuses %s, which is no private address of this server', (address) => {
    const { status, settings } = run(address);
    expect(status).toBe(2);
    expect(settings).toBeNull();
  });

  it('puts a domain behind HTTPS and keeps the app port on this machine', () => {
    const { settings } = run('Sahife.Ornek.com');
    expect(settings).toMatchObject({
      APP_URL: 'https://sahife.ornek.com',
      APP_PORT: '127.0.0.1:3000',
      SAHIFE_DOMAIN: 'sahife.ornek.com',
      COMPOSE_FILE: 'docker-compose.yml:sunucu/compose.yaml:sunucu/compose.https.yaml',
    });
    expect(settings!.SINGLE_USER_PASSWORD).toHaveLength(20);
  });

  it('leaves the password out only for this computer', () => {
    const { settings } = run('localhost', { SAHIFE_PORT: '8080' });
    expect(settings).toMatchObject({ APP_URL: 'http://localhost:8080', APP_PORT: '127.0.0.1:8080', TRUST_PROXY: 'false', SINGLE_USER_PASSWORD: '' });
  });

  it.each(['8.8.8.8', '999.1.1.1', 'http://sahife.ornek.com', 'a b', '--bilinmeyen'])('refuses %s and writes nothing', (address) => {
    const { status, settings } = run(address);
    expect(status).toBe(2);
    expect(settings).toBeNull();
  });

  it('never overwrites an earlier install', () => {
    writeFileSync(join(directory, '.env'), 'JWT_SECRET=eski\n');
    const { status, settings } = run('192.168.1.20');
    expect(status).toBe(1);
    expect(settings).toEqual({ JWT_SECRET: 'eski' });
  });

  it('stops when an earlier database is still there', () => {
    mkdirSync(join(directory, 'data/postgres'), { recursive: true });
    const { status, settings } = run('192.168.1.20');
    expect(status).toBe(1);
    expect(settings).toBeNull();
  });
});
