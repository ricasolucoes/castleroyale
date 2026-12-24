import { isApiError, isRetryable } from '@castleroyale/contracts';
import type * as ClientModule from '../src/api/client';
import { resolveApiUrl } from '../src/api/client';

describe('API error contract', () => {
  it('recognises the standard error envelope', () => {
    expect(
      isApiError({
        error: { code: 'INSUFFICIENT_RESOURCES', message: 'Not enough.', retryable: false },
      }),
    ).toBe(true);
  });

  it('does not mistake a success envelope for an error', () => {
    expect(isApiError({ data: { status: 'ok' } })).toBe(false);
  });

  it('agrees with the server about what is retryable', () => {
    // Mirrors ErrorCode::isRetryable() in PHP. A disagreement means the client
    // either gives up too early or hammers a permanent failure.
    expect(isRetryable('RATE_LIMITED')).toBe(true);
    expect(isRetryable('SERVER_ERROR')).toBe(true);
    expect(isRetryable('INSUFFICIENT_RESOURCES')).toBe(false);
    expect(isRetryable('VALIDATION_FAILED')).toBe(false);
  });
});

describe('development API URL', () => {
  it('replaces loopback with the computer serving Expo on a physical device', () => {
    expect(resolveApiUrl('http://localhost:8080/api/v1', '192.168.1.13:8099')).toBe(
      'http://192.168.1.13:8080/api/v1',
    );
  });

  it('keeps configured remote API URLs unchanged', () => {
    expect(resolveApiUrl('https://api.example.test/api/v1', '192.168.1.13:8099')).toBe(
      'https://api.example.test/api/v1',
    );
  });
});

describe('a request to the server', () => {
  type Client = typeof ClientModule;
  type Init = RequestInit & { headers: Headers; signal: AbortSignal };

  const realFetch = global.fetch;
  const realUrl = process.env['EXPO_PUBLIC_API_URL'];
  const fetchMock = jest.fn<Promise<Response>, [string, Init]>();
  const storage = { getTokens: jest.fn(), saveTokens: jest.fn(), clearTokens: jest.fn() };

  const answer = (status: number, body: unknown) =>
    ({ ok: status < 400, status, json: async () => body }) as Response;
  const refusal = (status: number, code: string) =>
    answer(status, { error: { code, message: 'x', retryable: false } });
  const renewed = answer(200, { data: { access_token: 'a2', refresh_token: 'r2' } });
  const silence = () => new Promise<never>(() => undefined);
  /** Like the real one: silent until aborted. */
  const untilAborted = (_url: string, { signal }: Init) =>
    new Promise<never>((_resolve, reject) => {
      const abort = () => reject(new Error('Aborted'));
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort);
    });
  const caught = (promise: Promise<unknown>) => promise.catch((cause: unknown) => cause);
  const renewals = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'));

  /** A fresh module each time: the address and the renewal in progress live in it. */
  function load(url = 'https://api.example.test'): Client {
    process.env['EXPO_PUBLIC_API_URL'] = url;
    jest.resetModules();
    jest.doMock('../src/features/auth/SecureStorage', () => storage);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../src/api/client') as Client;
  }

  /** Every request is told its access token expired, and the renewal goes as given. */
  function expireSession(renew: (url: string, init: Init) => Promise<Response>) {
    fetchMock.mockImplementation((url, init) => {
      if (url.endsWith('/auth/refresh')) return renew(url, init);
      const isRenewed = init.headers.get('Authorization') === 'Bearer a2';
      return Promise.resolve(isRenewed ? answer(200, { data: 'ok' }) : refusal(401, 'UNAUTHENTICATED'));
    });
  }

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    storage.getTokens.mockReset().mockResolvedValue({ access: 'a1', refresh: 'r1' });
    storage.saveTokens.mockReset().mockImplementation(async (access: string, refresh: string) => {
      storage.getTokens.mockResolvedValue({ access, refresh });
    });
    storage.clearTokens.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.dontMock('../src/features/auth/SecureStorage');
    global.fetch = realFetch;
    if (realUrl === undefined) delete process.env['EXPO_PUBLIC_API_URL'];
    else process.env['EXPO_PUBLIC_API_URL'] = realUrl;
  });

  it.each([
    ['the server never answers', silence],
    ['the body never ends', async () => ({ ok: true, status: 200, json: silence }) as unknown as Response],
  ])('fails as unanswered when %s', async (_case, serve) => {
    const client = load();
    fetchMock.mockImplementation(serve);
    const settled = jest.fn();
    const result = caught(client.apiRequest('/game/city')).then((error) => {
      settled();
      return error;
    });

    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalled();
    expect(await result).toBeInstanceOf(client.NetworkError);
    expect(await result).toMatchObject({ timedOut: true });
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('leaves no timer behind an answer or a failure', async () => {
    const client = load();
    const timers = jest.spyOn(global, 'setTimeout');

    fetchMock.mockResolvedValueOnce(answer(200, { data: 'ok' }));
    await expect(client.apiRequest('/game/city')).resolves.toBe('ok');
    expect(timers).toHaveBeenCalledWith(expect.any(Function), client.REQUEST_TIMEOUT_MS);
    expect(jest.getTimerCount()).toBe(0);

    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const failure = await caught(client.apiRequest('/game/city'));
    expect(failure).toBeInstanceOf(client.NetworkError);
    expect(failure).toMatchObject({ timedOut: false });
    expect(jest.getTimerCount()).toBe(0);
    timers.mockRestore();
  });

  it('tries the development address after a refused connection, but not after the deadline', async () => {
    const client = load('http://localhost:8080');
    fetchMock.mockImplementation(untilAborted);
    const result = caught(client.apiRequest('/order', { method: 'POST' }));
    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS);

    expect(await result).toBeInstanceOf(client.NetworkError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);

    fetchMock.mockReset();
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    fetchMock.mockResolvedValueOnce(answer(200, { data: 'ok' }));
    await expect(client.apiRequest('/order', { method: 'POST' })).resolves.toBe('ok');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'http://localhost:8080/order',
      'http://192.168.1.5:8080/order',
    ]);
  });

  it('shares one deadline between the two development addresses', async () => {
    const client = load('http://localhost:8080');
    fetchMock.mockImplementationOnce(
      () => new Promise((_resolve, reject) => setTimeout(() => reject(new Error('refused')), 5_000)),
    );
    fetchMock.mockImplementationOnce(untilAborted);
    const settled = jest.fn();
    void caught(client.apiRequest('/order', { method: 'POST' })).then(settled);

    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(settled).toHaveBeenCalledWith(expect.any(client.NetworkError));
  });

  it.each(['before', 'after'])("obeys the caller's signal, aborted %s sending", async (moment) => {
    const client = load();
    const caller = new AbortController();
    fetchMock.mockImplementation(untilAborted);
    if (moment === 'before') caller.abort();
    const result = caught(client.apiRequest('/game/city', { signal: caller.signal }));
    await jest.advanceTimersByTimeAsync(0);
    if (moment === 'after') caller.abort();

    const error = await result;
    expect(error).toBeInstanceOf(client.NetworkError);
    expect(error).toMatchObject({ message: 'Aborted', timedOut: false });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('still has a deadline when the caller passes a signal', async () => {
    const client = load();
    fetchMock.mockImplementation(untilAborted);
    const caller = new AbortController();
    const result = caught(client.apiRequest('/game/city', { signal: caller.signal }));
    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS);

    expect(await result).toBeInstanceOf(client.NetworkError);
    expect(caller.signal.aborted).toBe(false);
  });

  it.each([
    ['the connection drops', () => Promise.reject(new Error('dropped')), { name: 'NetworkError' }],
    ['no answer comes', silence, { name: 'NetworkError' }],
    ['the gateway fails', async () => answer(502, null), { name: 'UnexpectedResponseError', status: 502 }],
    ['a gateway page refuses it', async () => answer(403, null), { name: 'UnexpectedResponseError', status: 403 }],
    ['the answer has no tokens', async () => answer(200, { data: {} }), { name: 'UnexpectedResponseError' }],
    ['the server fails', async () => refusal(500, 'SERVER_ERROR'), { name: 'ApiError', status: 500 }],
    ['there were too many', async () => refusal(429, 'RATE_LIMITED'), { name: 'ApiError', status: 429 }],
  ])('keeps the session when, during renewal, %s', async (_case, renew, expected) => {
    const client = load();
    expireSession(renew);
    const result = caught(client.authenticatedRequest('/game/city'));
    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS);

    expect(await result).toMatchObject(expected);
    expect(storage.clearTokens).not.toHaveBeenCalled();
    expect(storage.saveTokens).not.toHaveBeenCalled();
  });

  it.each([
    ['dropped', () => Promise.reject(new Error('dropped'))],
    ['never answered', silence],
  ])('repeats a renewal that was %s with the same key, so the server replays it', async (_case, lose) => {
    const client = load();
    expireSession(lose);
    const lost = caught(client.authenticatedRequest('/game/city'));
    await jest.advanceTimersByTimeAsync(client.REQUEST_TIMEOUT_MS);
    await lost;
    expireSession(async () => renewed);
    await expect(client.authenticatedRequest('/game/city')).resolves.toBe('ok');

    const keys = renewals().map(([, init]) => new Headers(init.headers).get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('ends the session when the server refuses the renewal', async () => {
    const client = load();
    expireSession(async () => refusal(401, 'TOKEN_EXPIRED'));

    expect(await caught(client.authenticatedRequest('/game/city'))).toMatchObject({
      name: 'ApiError',
      code: 'UNAUTHENTICATED',
    });
    expect(storage.clearTokens).toHaveBeenCalledTimes(1);
  });

  it('ends the session when there is nothing to renew it with', async () => {
    const client = load();
    storage.getTokens.mockResolvedValue({ access: 'a1', refresh: null });
    expireSession(async () => renewed);

    expect(await caught(client.authenticatedRequest('/game/city'))).toMatchObject({ status: 401 });
    expect(renewals()).toHaveLength(0);
    expect(storage.clearTokens).toHaveBeenCalledTimes(1);
  });

  it.each(['before sending', 'when renewing'])('keeps the session when it is locked %s', async (moment) => {
    const client = load();
    const locked = new Error('locked');
    if (moment === 'when renewing') storage.getTokens.mockResolvedValueOnce({ access: 'a1', refresh: 'r1' });
    storage.getTokens.mockRejectedValue(locked);
    expireSession(async () => renewed);

    expect(await caught(client.authenticatedRequest('/game/city'))).toBe(locked);
    expect(fetchMock).toHaveBeenCalledTimes(moment === 'when renewing' ? 1 : 0);
    expect(storage.clearTokens).not.toHaveBeenCalled();
  });

  it('renews once for simultaneous requests, whether it works or not', async () => {
    const client = load();
    const both = () =>
      Promise.all([
        caught(client.authenticatedRequest('/game/city')),
        caught(client.authenticatedRequest('/game/world')),
      ]);

    expireSession(() => Promise.reject(new Error('dropped')));
    expect(await both()).toEqual([expect.any(client.NetworkError), expect.any(client.NetworkError)]);
    expect(renewals()).toHaveLength(1);

    expireSession(async () => renewed);
    expect(await both()).toEqual(['ok', 'ok']);
    expect(renewals()).toHaveLength(2);
    expect(storage.saveTokens).toHaveBeenCalledTimes(1);
  });
});
