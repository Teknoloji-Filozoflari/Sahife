import { validateEnv } from './env.validation';

const base = { JWT_SECRET: 'x'.repeat(32), SINGLE_USER: 'true', APP_URL: 'http://localhost:3000' };
const password = 'uzun-bir-parola';

describe('single-user environment', () => {
  it('ignores the other settings while SINGLE_USER is off', () => {
    expect(() => validateEnv({ ...base, SINGLE_USER: 'false', APP_URL: 'https://kitap.example.com', SINGLE_USER_PASSWORD: 'x' })).not.toThrow();
  });

  it('accepts any address when a password is set', () => {
    expect(() => validateEnv({ ...base, APP_URL: 'https://kitap.example.com', SINGLE_USER_PASSWORD: password })).not.toThrow();
  });

  it.each([
    ['an IPv4 loopback listener', { HOST: '127.0.0.1' }],
    ['an IPv6 loopback listener', { HOST: '::1', APP_URL: 'http://[::1]:3000' }],
    ['a port published on loopback', { SINGLE_USER_PUBLISHED_PORT: '127.0.0.1:3000' }],
    ['a port published on IPv6 loopback', { SINGLE_USER_PUBLISHED_PORT: '[::1]:3000' }],
  ])('runs without a password behind %s', (_name, env) => {
    expect(() => validateEnv({ ...base, ...env })).not.toThrow();
  });

  it.each([
    ['the default listener', {}],
    ['every interface', { HOST: '0.0.0.0' }],
    ['a network address', { HOST: '192.168.1.20' }],
    ['a port published everywhere', { SINGLE_USER_PUBLISHED_PORT: '3000' }],
    ['a port published on every interface', { SINGLE_USER_PUBLISHED_PORT: '0.0.0.0:3000' }],
    ['a port published on the network', { SINGLE_USER_PUBLISHED_PORT: '192.168.1.20:3000' }],
    ['a name that only starts like loopback', { SINGLE_USER_PUBLISHED_PORT: '127.0.0.1.example.com:3000' }],
    ['a public APP_URL', { HOST: '127.0.0.1', APP_URL: 'https://kitap.example.com' }],
    ['a public CLIENT_URL', { HOST: '127.0.0.1', CLIENT_URL: 'https://kitap.example.com' }],
    ['an empty password', { SINGLE_USER_PASSWORD: '' }],
  ])('refuses to start without a password on %s', (_name, env) => {
    expect(() => validateEnv({ ...base, ...env })).toThrow('SINGLE_USER_PASSWORD is required');
  });

  it.each([
    ['short', 'kisa', 'at least 8 characters'],
    ['longer than bcrypt reads', 'ş'.repeat(37), 'at most 72 bytes'],
    ['blank', '         ', 'must not start or end with a space'],
  ])('refuses a password that is %s', (_name, value, message) => {
    expect(() => validateEnv({ ...base, SINGLE_USER_PASSWORD: value })).toThrow(message);
  });

  it('refuses modes that sign people in another way', () => {
    expect(() => validateEnv({ ...base, SINGLE_USER_PASSWORD: password, DISABLE_LOCAL_AUTH: 'true' })).toThrow('DISABLE_LOCAL_AUTH');
  });
});
