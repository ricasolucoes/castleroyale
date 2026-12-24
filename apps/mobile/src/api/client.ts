/**
 * API client.
 *
 * One place that knows how to talk to the server: correlation ids, the response
 * envelope, and error normalisation. Screens never call `fetch` directly.
 *
 * Auth token attachment and single-flight refresh arrive with GSD Phase 03.
 */

import Constants from 'expo-constants';
import { isApiError, type AuthTokens, type ErrorCode, type ErrorResponse } from '@castleroyale/contracts';
import { clearTokens, getTokens, saveTokens } from '@/features/auth/SecureStorage';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };

function hostFromHostUri(hostUri: string): string | null {
  if (hostUri.startsWith('[')) {
    const closingBracket = hostUri.indexOf(']');
    return closingBracket > 1 ? hostUri.slice(1, closingBracket) : null;
  }

  const separator = hostUri.lastIndexOf(':');
  return separator > 0 ? hostUri.slice(0, separator) : hostUri;
}

/**
 * A phone's localhost is the phone itself. During Expo LAN development, point
 * the local API at the same computer that serves the Metro bundle instead.
 */
export function resolveApiUrl(configuredUrl: string, hostUri?: string): string {
  if (!hostUri) return configuredUrl;

  const developmentHost = hostFromHostUri(hostUri);
  if (!developmentHost) return configuredUrl;

  try {
    const apiUrl = new URL(configuredUrl);
    const configuredHost = apiUrl.hostname.replace(/^\[|\]$/g, '');
    const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(configuredHost);

    if (!isLoopback) return configuredUrl;

    apiUrl.hostname = developmentHost;
    return apiUrl.toString().replace(/\/$/, '');
  } catch {
    return configuredUrl;
  }
}

const configuredApiUrl =
  process.env['EXPO_PUBLIC_API_URL'] ?? extra.apiUrl ?? 'https://castleroyale.ricasolucoes.com.br/api/v1';

export const API_URL = resolveApiUrl(configuredApiUrl, Constants.expoConfig?.hostUri);

/**
 * A failure the server described in its own vocabulary.
 *
 * Callers branch on `code`, never on `message` — messages are localised and
 * change freely (docs/api/api-guidelines.md).
 */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;
  readonly retryable: boolean;
  readonly status: number;

  constructor(status: number, body: ErrorResponse) {
    super(body.error.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.error.code;
    this.details = body.error.details;
    this.retryable = body.error.retryable;
  }
}

/** A request that got no answer. Why is not known. */
export class NetworkError extends Error {
  /** It waited the whole of {@link REQUEST_TIMEOUT_MS}, unlike a refused or dropped connection. */
  readonly timedOut: boolean;

  constructor(message: string, { timedOut = false }: { timedOut?: boolean } = {}) {
    super(message);
    this.name = 'NetworkError';
    this.timedOut = timedOut;
  }
}

/** An answer outside the API's vocabulary, such as a gateway's HTML page. */
export class UnexpectedResponseError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Unexpected ${status} response`);
    this.name = 'UnexpectedResponseError';
    this.status = status;
  }
}

function requestId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function idempotencyKey(): string {
  const nativeUuid = globalThis.crypto?.randomUUID;
  if (nativeUuid) return nativeUuid.call(globalThis.crypto);

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 18)}`;
}

/**
 * How long one exchange with the server may take, from sending to the last byte
 * of the answer. Long enough for a slow mobile connection to open and carry a
 * small JSON body: cutting short an order that would have arrived leaves the
 * player in doubt about it, which costs more than a few extra seconds.
 */
export const REQUEST_TIMEOUT_MS = 20_000;

let activeApiUrl = API_URL;

async function fetchWithFallback(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${activeApiUrl}${path}`, init);
  } catch (cause) {
    // An aborted request may have reached the server: sending it elsewhere could repeat an order.
    const isLoopback = activeApiUrl.includes('localhost') || activeApiUrl.includes('127.0.0.1');
    if (isLoopback && !init.signal?.aborted) {
      const fallbackUrl = activeApiUrl.replace(/localhost|127\.0\.0\.1/, '192.168.1.5');
      try {
        const response = await fetch(`${fallbackUrl}${path}`, init);
        activeApiUrl = fallbackUrl;
        return response;
      } catch {
        // Continue to throw original cause
      }
    }
    throw cause;
  }
}

type Exchange = { response: Response; body: unknown };

/** Sends a request and reads its answer within {@link REQUEST_TIMEOUT_MS}. */
async function exchange(path: string, init: RequestInit): Promise<Exchange> {
  const controller = new AbortController();
  const callerSignal = init.signal;
  const forwardAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) forwardAbort();
  else callerSignal?.addEventListener('abort', forwardAbort);

  let timer: ReturnType<typeof setTimeout> | undefined;
  // Aborting is not enough: on a device, Expo's fetch never settles a body read that was cut off.
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new NetworkError(`No answer within ${REQUEST_TIMEOUT_MS} ms`, { timedOut: true }));
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
  });

  const answer = async (): Promise<Exchange> => {
    let response: Response;
    try {
      response = await fetchWithFallback(path, { ...init, signal: controller.signal });
    } catch (cause) {
      throw new NetworkError((cause as Error).message);
    }
    return { response, body: await response.json().catch(() => null) };
  };

  try {
    return await Promise.race([answer(), deadline]);
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', forwardAbort);
  }
}

function isTokenAnswer(body: unknown): body is { data: AuthTokens } {
  const tokens = (body as { data?: Partial<AuthTokens> | null } | null)?.data;
  return typeof tokens?.access_token === 'string' && typeof tokens.refresh_token === 'string';
}

let refreshPromise: Promise<string | null> | null = null;

/**
 * The key of the last renewal, kept for as long as its token is.
 *
 * The server retires a refresh token on use and treats a second use as theft.
 * If the answer was lost, only the same key gets it replayed.
 */
let renewal: { refresh: string; key: string } | null = null;

/**
 * Resolves to null only when the session is over: there is nothing to renew
 * with, or the server refused it. Any other failure is thrown, because it says
 * nothing about the tokens, and a guest who loses them loses the account.
 */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise !== null) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const { refresh } = await getTokens();
      if (!refresh) return null;
      if (renewal?.refresh !== refresh) renewal = { refresh, key: idempotencyKey() };

      const { response, body } = await exchange('/auth/refresh', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Idempotency-Key': renewal.key,
          'X-Request-Id': requestId(),
        },
        body: JSON.stringify({ refresh_token: refresh }),
      });

      if (response.ok && isTokenAnswer(body)) {
        await saveTokens(body.data.access_token, body.data.refresh_token);
        return body.data.access_token;
      }
      if (response.ok || !isApiError(body)) throw new UnexpectedResponseError(response.status);
      if (response.status === 401 || response.status === 403) return null;
      throw new ApiError(response.status, body);
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

type ApiRequestOptions = {
  authenticated?: boolean;
  isRetry?: boolean;
};

async function send<TData>(path: string, init: RequestInit, options: ApiRequestOptions): Promise<TData> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('Content-Type', 'application/json');
  headers.set('X-Request-Id', requestId());

  const method = (init.method ?? 'GET').toUpperCase();
  if ((method === 'POST' || method === 'DELETE') && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', idempotencyKey());
  }

  if (options.authenticated) {
    const { access } = await getTokens();
    if (access) headers.set('Authorization', `Bearer ${access}`);
  }

  const { response, body } = await exchange(path, { ...init, headers });

  if (response.status === 401 && options.authenticated && !options.isRetry && path !== '/auth/refresh') {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers.set('Authorization', `Bearer ${newAccess}`);
      return send<TData>(path, { ...init, headers }, { ...options, isRetry: true });
    }

    await clearTokens();
  }

  if (!response.ok) {
    if (isApiError(body)) throw new ApiError(response.status, body);
    throw new UnexpectedResponseError(response.status);
  }

  return (body as { data: TData }).data;
}

export function apiRequest<TData>(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<TData> {
  return send<TData>(path, init, options);
}

export function authenticatedRequest<TData>(path: string, init: RequestInit = {}): Promise<TData> {
  return apiRequest<TData>(path, init, { authenticated: true });
}
