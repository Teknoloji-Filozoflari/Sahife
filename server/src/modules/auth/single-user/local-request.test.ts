import { isDirectLocalRequest } from './local-request';

describe('isDirectLocalRequest', () => {
  it.each([
    [{ host: 'localhost:3000' }],
    [{ host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' }],
    [{ host: '[::1]:3000', origin: 'http://[::1]:3000' }],
    [{ host: 'localhost' }],
  ])('accepts a browser on this computer: %o', (headers) => {
    expect(isDirectLocalRequest({ headers })).toBe(true);
  });

  it.each([
    [{}],
    [{ host: '192.168.1.20:3000' }],
    [{ host: 'kitap.example.com' }],
    [{ host: 'localhost.example.com:3000' }],
    [{ host: '127.0.0.1.example.com' }],
    [{ host: 'localhost@example.com' }],
    [{ host: 'localhost:3000', origin: 'https://example.com' }],
    [{ host: 'localhost:3000', origin: 'null' }],
    [{ host: 'localhost:3000', 'x-forwarded-for': '127.0.0.1' }],
    [{ host: 'localhost:3000', 'x-forwarded-host': 'localhost' }],
    [{ host: 'localhost:3000', 'x-forwarded-proto': 'https' }],
    [{ host: 'localhost:3000', 'x-real-ip': '127.0.0.1' }],
    [{ host: 'localhost:3000', forwarded: 'for=127.0.0.1' }],
    [{ host: 'localhost:3000', via: '1.1 proxy' }],
  ])('refuses anything a proxy, another device or another website could send: %o', (headers) => {
    expect(isDirectLocalRequest({ headers })).toBe(false);
  });
});
