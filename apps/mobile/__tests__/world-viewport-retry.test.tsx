import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiRequest } from '../src/api/client';
import { useWorldViewport } from '../src/features/world/data/useWorldViewport';

jest.mock('../src/api/client', () => ({ apiRequest: jest.fn() }));
jest.mock('../src/features/world/data/WorldRegionCache', () => ({
  readWorldRegion: () => null,
  writeWorldRegion: jest.fn(),
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const BOUNDS = { minX: 0, maxX: 4, minY: 0, maxY: 4 };

let client: QueryClient;
beforeEach(() => {
  onlineManager.setOnline(false);
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: 2, retryDelay: 20 } },
  });
});
afterEach(() => {
  act(() => onlineManager.setOnline(true));
  client.clear();
});

it('loads the terrain on a retry, with the device still said to be offline', async () => {
  request.mockRejectedValueOnce(new TypeError('Network request failed'));
  const { result } = renderHook(() => useWorldViewport(BOUNDS, 'w'), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  // Asked once in spite of the signal, then paused instead of asking again.
  await waitFor(() => expect(result.current.fetchStatus).toBe('paused'));
  expect(request).toHaveBeenCalledTimes(1);

  request.mockResolvedValue({ world: { id: 'w' }, tiles: [] });
  await act(() => result.current.retry());
  await waitFor(() => expect(result.current.data?.cacheStatus).toBe('fresh'));
});
