import type { FastifyRequest } from 'fastify';

import { hostWithoutPort, isLoopbackHost, isLoopbackUrl } from '../../../common/utils/loopback.utils';

const FORWARDING_HEADERS = ['forwarded', 'via', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip'];

/**
 * Whether a browser on this computer opened the app itself. Never judged by `request.ip`, which a proxy
 * or a forged header can turn into a local address. The Host check also stops a website that points its
 * own name at 127.0.0.1.
 */
export function isDirectLocalRequest(request: Pick<FastifyRequest, 'headers'>): boolean {
  const { headers } = request;
  if (FORWARDING_HEADERS.some((name) => headers[name] !== undefined)) return false;
  if (!isLoopbackHost(hostWithoutPort(headers.host ?? ''))) return false;
  return headers.origin === undefined || isLoopbackUrl(headers.origin);
}
