import { hostWithoutPort, isLoopbackHost, isLoopbackUrl } from '../common/utils/loopback.utils';

const MIN_PASSWORD_LENGTH = 8;
/** bcrypt ignores everything after this many bytes. */
const MAX_PASSWORD_BYTES = 72;

interface SingleUserEnv {
  password?: string;
  host?: string;
  /** What the container publishes, such as `127.0.0.1:3000`. Compose fills it in, since the app cannot see it. */
  publishedPort?: string;
  urls: (string | undefined)[];
  publicDemo: boolean;
  passwordLoginDisabled: boolean;
}

function listensOnlyHere({ host, publishedPort }: SingleUserEnv): boolean {
  if (host && isLoopbackHost(host)) return true;
  return Boolean(publishedPort) && /:\d+$/.test(publishedPort ?? '') && isLoopbackHost(hostWithoutPort(publishedPort ?? ''));
}

/** Why these settings must not start, or null. Without a password, only a server nobody else can reach may open. */
export function singleUserEnvError(env: SingleUserEnv): string | null {
  if (env.publicDemo) return 'SINGLE_USER: SINGLE_USER cannot be combined with PUBLIC_DEMO';
  if (env.passwordLoginDisabled) return 'SINGLE_USER: SINGLE_USER cannot be combined with DISABLE_LOCAL_AUTH';

  if (env.password) {
    if (env.password.trim() !== env.password) return 'SINGLE_USER_PASSWORD: SINGLE_USER_PASSWORD must not start or end with a space';
    if (env.password.length < MIN_PASSWORD_LENGTH) {
      return `SINGLE_USER_PASSWORD: SINGLE_USER_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`;
    }
    if (Buffer.byteLength(env.password) > MAX_PASSWORD_BYTES) {
      return `SINGLE_USER_PASSWORD: SINGLE_USER_PASSWORD must be at most ${MAX_PASSWORD_BYTES} bytes`;
    }
    return null;
  }

  const localUrls = env.urls.every((url) => url === undefined || isLoopbackUrl(url));
  if (listensOnlyHere(env) && localUrls) return null;
  return (
    'SINGLE_USER_PASSWORD: SINGLE_USER_PASSWORD is required because other devices could reach this server. ' +
    'To run without a password, listen only on this computer (HOST=127.0.0.1, or APP_PORT=127.0.0.1:3000 with Docker Compose) ' +
    'and set APP_URL to a localhost address'
  );
}
