import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { useQuery } from '@tanstack/react-query';

import RootLayout from '../app/_layout';
import { apiRequest, REQUEST_TIMEOUT_MS } from '../src/api/client';

jest.mock('../src/features/auth/SecureStorage', () => ({
  getTokens: jest.fn(async () => ({ access: null, refresh: null })),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
// The route on screen, under the real providers.
jest.mock('expo-router', () => ({ Stack: () => <MockScreen /> }));

function MockScreen() {
  const { error } = useQuery({
    queryKey: ['probe'],
    queryFn: () => apiRequest('/game/city'),
    networkMode: 'offlineFirst',
    gcTime: Infinity,
  });
  return <Text>{error ? 'failed' : 'waiting'}</Text>;
}

describe('a query that fails', () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const serverError = (retryable: boolean) => async () => ({
    ok: false,
    status: 500,
    json: async () => ({ error: { code: 'SERVER_ERROR', message: 'x', retryable } }),
  });

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    screen.unmount();
    jest.useRealTimers();
    global.fetch = realFetch;
  });

  it('says so after one deadline when the server is silent, and does not ask again', async () => {
    fetchMock.mockImplementation(() => new Promise(() => undefined));
    render(<RootLayout />);

    await pass(REQUEST_TIMEOUT_MS - 1_000);
    expect(screen.getByText('waiting')).toBeTruthy();
    await pass(1_500);
    expect(screen.getByText('failed')).toBeTruthy();
    await pass(REQUEST_TIMEOUT_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a refused connection', () => Promise.reject(new TypeError('Network request failed')), 3],
    ['an error the server calls retryable', serverError(true), 4],
    ['an error it does not', serverError(false), 1],
  ])('asks again as before after %s', async (_case, serve, attempts) => {
    fetchMock.mockImplementation(serve);
    render(<RootLayout />);
    await pass(60_000);

    expect(screen.getByText('failed')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(attempts);
  });
});
