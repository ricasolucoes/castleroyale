import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CityData } from '@castleroyale/contracts';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';

import { ApiError, apiRequest } from '../src/api/client';
import CityScreen from '../app/(tabs)/city';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('../src/features/city/realtime/useCityRealtime', () => ({
  useCityRealtime: jest.fn(),
}));

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

let mockSaysUpgradeOffline = false;
// The scene has its own suite; here it only has to stay on screen with its notice.
jest.mock('../src/features/city/components/CityScene', () => ({
  CityScene: ({ city, notice }: { city: CityData; notice?: (says: boolean) => React.ReactNode }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return (
      <>
        <Text>{city.city.name_key}</Text>
        {notice?.(mockSaysUpgradeOffline)}
      </>
    );
  },
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const CITY = { city: { id: 'city-1', name_key: 'city.starter_name' }, realtime: null };

// Below, `waitFor` compares booleans: a failed `toBeNull` prints the whole fiber
// tree on every poll, which is slow enough to eat the timeout.
function renderCity(queries: { retry: number; retryDelay?: number } = { retry: 0 }) {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, ...queries } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <CityScreen />
    </QueryClientProvider>,
  );
  return { client, ...view };
}

describe('city screen without a connection', () => {
  beforeEach(() => request.mockReset());
  afterEach(() => act(() => onlineManager.setOnline(true)));

  it('keeps the cached city with a notice, and drops the notice when the query recovers', async () => {
    request.mockResolvedValueOnce(CITY);
    const { client, findByText, getByText, queryByText, unmount } = renderCity();
    await findByText('city.starter_name');
    expect(queryByText('city.stale')).toBeNull();

    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await act(() => client.refetchQueries({ queryKey: ['game', 'city'] }));

    expect(await findByText('failure.unreachable_title')).toBeTruthy();
    expect(getByText('city.stale')).toBeTruthy();
    expect(getByText('city.starter_name')).toBeTruthy();
    expect(queryByText('errors.network')).toBeNull();

    request.mockResolvedValueOnce(CITY);
    fireEvent.press(getByText('common.refresh_stale'));

    await waitFor(() => expect(queryByText('city.stale') === null).toBe(true));
    expect(getByText('city.starter_name')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(3);
    unmount();
    client.clear();
  });

  it('gives the whole screen to the error only when there is no city to show', async () => {
    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    const { client, findByText, queryByText, unmount } = renderCity();

    expect(await findByText('failure.unreachable_title')).toBeTruthy();
    expect(queryByText('city.stale')).toBeNull();
    unmount();
    client.clear();
  });

  it("names the server, not a missing connection, when the server answered", async () => {
    request.mockResolvedValueOnce(CITY);
    const { client, findByText, getByText, queryByText, unmount } = renderCity();
    await findByText('city.starter_name');

    request.mockRejectedValueOnce(
      new ApiError(500, {
        error: { code: 'SERVER_ERROR', message: 'x', retryable: false },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
    );
    await act(() => client.refetchQueries({ queryKey: ['game', 'city'] }));

    expect(await findByText('failure.server_notice')).toBeTruthy();
    expect(getByText('city.stale')).toBeTruthy();
    expect(queryByText('common.offline')).toBeNull();
    expect(queryByText('failure.unreachable_title')).toBeNull();
    unmount();
    client.clear();
  });

  it.each([true, false])('says that upgrading takes a connection when the scene asks: %s', async (asks) => {
    const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
    mockSaysUpgradeOffline = asks;
    request.mockResolvedValueOnce(CITY);
    const { client, findByText, queryByText, unmount } = renderCity();
    await findByText('city.starter_name');

    Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: false });
    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await act(() => client.refetchQueries({ queryKey: ['game', 'city'] }));

    expect(await findByText('common.offline')).toBeTruthy();
    expect(queryByText('building.upgrade_offline_short') !== null).toBe(asks);
    expect(queryByText('city.stale') !== null).toBe(!asks);

    unmount();
    client.clear();
    mockSaysUpgradeOffline = false;
    if (realOnLine) Object.defineProperty(globalThis.navigator, 'onLine', realOnLine);
    else Reflect.deleteProperty(globalThis.navigator, 'onLine');
  });

  it.each(SUPPORTED_LOCALES)('has the notice written in %s', (locale) => {
    const { city, common, failure } = CATALOGUES[locale];

    expect(common.offline.trim()).toBeTruthy();
    expect(failure.unreachable_title.trim()).toBeTruthy();
    expect(city.stale.trim()).toBeTruthy();
  });

  describe('when the device reports itself offline', () => {
    const offline = { retry: 2, retryDelay: 50 };

    it('says there is no connection, really tries again on demand, and recovers by itself', async () => {
      request.mockResolvedValueOnce(CITY);
      const { client, findByRole, findByText, getByText, queryByText, unmount } =
        renderCity(offline);
      await findByText('city.starter_name');

      act(() => onlineManager.setOnline(false));
      request.mockRejectedValue(new TypeError('Network request failed'));
      act(() => void client.refetchQueries({ queryKey: ['game', 'city'] }));

      expect(await findByText('common.offline')).toBeTruthy();
      expect(client.getQueryState(['game', 'city'])?.fetchStatus).toBe('paused');
      expect(getByText('city.starter_name')).toBeTruthy();

      const attempts = request.mock.calls.length;
      fireEvent.press(getByText('common.refresh_stale'));

      // The attempt shows, the notice does not blink, and the button comes back.
      expect(await findByRole('button', { name: 'common.refresh_stale', busy: true })).toBeTruthy();
      expect(getByText('common.offline')).toBeTruthy();
      expect(await findByRole('button', { name: 'common.refresh_stale', disabled: false })).toBeTruthy();
      expect(request.mock.calls.length).toBe(attempts + 1);

      request.mockResolvedValue(CITY);
      act(() => onlineManager.setOnline(true));

      await waitFor(() => expect(queryByText('common.offline') === null).toBe(true));
      expect(queryByText('city.stale')).toBeNull();
      expect(getByText('city.starter_name')).toBeTruthy();
      unmount();
      client.clear();
    });

    it('does not load forever when there is no city yet', async () => {
      onlineManager.setOnline(false);
      request.mockRejectedValue(new TypeError('Network request failed'));
      const { client, findByRole, findByText, getByText, unmount } = renderCity(offline);

      expect(await findByText('common.offline')).toBeTruthy();

      const attempts = request.mock.calls.length;
      fireEvent.press(getByText('common.retry'));
      expect(await findByRole('button', { name: 'common.retry', busy: true })).toBeTruthy();
      expect(getByText('common.offline')).toBeTruthy();
      expect(await findByRole('button', { name: 'common.retry', disabled: false })).toBeTruthy();
      expect(getByText('common.offline')).toBeTruthy();
      expect(request.mock.calls.length).toBe(attempts + 1);

      request.mockResolvedValue(CITY);
      act(() => onlineManager.setOnline(true));
      expect(await findByText('city.starter_name')).toBeTruthy();
      unmount();
      client.clear();
    });
  });
});
