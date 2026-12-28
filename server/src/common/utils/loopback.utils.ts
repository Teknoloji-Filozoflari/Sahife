import { isIP } from 'node:net';

/** Whether a host name or address, with or without IPv6 brackets, always means this computer. */
export function isLoopbackHost(host: string): boolean {
  const name = host
    .trim()
    .toLowerCase()
    .replace(/^\[(.*)\]$/, '$1');
  if (name === 'localhost' || name === '::1') return true;
  return isIP(name) === 4 && name.startsWith('127.');
}

/** The host part of `host`, `host:port`, `[ipv6]` or `[ipv6]:port`; empty when it is anything else. */
export function hostWithoutPort(value: string): string {
  return /^(\[[^\]]+\]|[^:[\]@/]+)(?::\d+)?$/.exec(value.trim())?.[1] ?? '';
}

export function isLoopbackUrl(value: string): boolean {
  return URL.canParse(value) && isLoopbackHost(new URL(value).hostname);
}
