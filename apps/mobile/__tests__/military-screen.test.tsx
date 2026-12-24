import React from 'react';
import { Dimensions, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MilitaryData } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '../src/api/client';
import { formatInteger } from '../src/shared/utils/formatInteger';
import MilitaryScreen from '../app/(tabs)/military';

let mockFocus: () => void = () => undefined;

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

function unit(code: string, quantity: number): MilitaryData['units'][number] {
  return {
    code,
    name_key: `units.${code}`,
    unit_class: 'infantry',
    quantity,
    power_per_unit: 20,
    total_power: quantity * 20,
  };
}

function military(...units: MilitaryData['units']): MilitaryData {
  return {
    city: { id: 'city-1', name_key: 'city.starter_name' },
    units,
    total_power: units.reduce((sum, { total_power }) => sum + total_power, 0),
  } as MilitaryData;
}

let client: QueryClient;
function open() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 30_000 } },
  });
  render(
    <QueryClientProvider client={client}>
      <MilitaryScreen />
    </QueryClientProvider>,
  );
}
const refetch = () => act(() => client.refetchQueries({ queryKey: ['game', 'military'] }));

describe('formatInteger', () => {
  it.each([
    ['pt-BR', 6800, '6.800'],
    ['en', 6800, '6,800'],
    ['es', 6800, '6.800'],
    ['pt-BR', 25_000_000, '25.000.000'],
    ['en', 340, '340'],
    ['es', 0, '0'],
  ] as const)('%s writes %d as %s', (locale, value, expected) => {
    expect(formatInteger(value, locale)).toBe(expected);
  });
});

describe('military screen', () => {
  beforeEach(() => request.mockReset());
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
    client.clear();
    jest.restoreAllMocks();
  });

  it('shows the power once, and explains it by the lone unit', async () => {
    request.mockResolvedValue(military(unit('militia', 340)));
    open();

    expect(await screen.findByText('6.800')).toBeTruthy();
    expect(screen.getByLabelText('Milícia, Infantaria, 340 unidades, 20 de poder cada')).toBeTruthy();
    expect(screen.queryByText('6.800 de poder')).toBeNull();
    expect(screen.getByText('Ainda não é possível treinar tropas.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('keeps its reading column on a tablet, where the profile takes the whole width', async () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const tablet = { width: 820, height: 1180, scale: 1, fontScale: 1 };
    Dimensions.set({ window: tablet, screen: tablet });
    request.mockResolvedValue(military(unit('militia', 340)));
    open();
    await screen.findByText('6.800');

    const content = screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle'];
    expect(StyleSheet.flatten(content)).toMatchObject({ maxWidth: 576, alignSelf: 'center' });
    act(() => Dimensions.set(initial));
  });

  it("gives each unit's own total when there is more than one", async () => {
    request.mockResolvedValue(military(unit('militia', 340), unit('other', 1)));
    open();

    expect(await screen.findByText('6.820')).toBeTruthy();
    expect(screen.getByText('6.800 de poder')).toBeTruthy();
    expect(screen.getByText('1 unidade')).toBeTruthy();
  });

  it.each([
    ['the list is empty', military()],
    ['every unit is at zero', military(unit('militia', 0))],
  ])('says there are no troops when %s', async (_case, data) => {
    request.mockResolvedValue(data);
    open();

    expect(await screen.findByText('Não há tropas em Aurora.')).toBeTruthy();
    expect(screen.getByText('Ainda não é possível treinar tropas.')).toBeTruthy();
    expect(screen.queryByText('Milícia')).toBeNull();
  });

  it('keeps the troops on screen when a refresh fails, and recovers on demand', async () => {
    request.mockResolvedValueOnce(military(unit('militia', 340)));
    open();
    await screen.findByText('6.800');

    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await refetch();
    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();
    expect(screen.getByText('As tropas podem estar desatualizadas.')).toBeTruthy();
    expect(screen.getByText('6.800')).toBeTruthy();

    request.mockResolvedValueOnce(military(unit('militia', 341)));
    fireEvent.press(screen.getByText('Tentar novamente'));
    expect(await screen.findByText('6.820')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByText('Não foi possível conectar') === null).toBe(true),
    );
  });

  it("gives the server's reason when it answered with a failure", async () => {
    request.mockResolvedValueOnce(military(unit('militia', 340)));
    open();
    await screen.findByText('6.800');

    request.mockRejectedValueOnce(
      new ApiError(500, { error: { code: 'SERVER_ERROR', message: 'x', retryable: false } }),
    );
    await refetch();
    expect(
      await screen.findByText('Erro no servidor. Tente novamente em instantes.'),
    ).toBeTruthy();
    expect(screen.queryByText('Sem conexão')).toBeNull();
    expect(screen.queryByText('Não foi possível conectar')).toBeNull();
  });

  it('keeps the title in place while loading, failing, retrying and loaded', async () => {
    const title = () => screen.getByRole('header', { name: 'Militar' });
    let fail: (error: Error) => void = () => undefined;
    request.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
    open();
    expect(screen.getByText('Carregando tropas...')).toBeTruthy();
    expect(title()).toBeTruthy();

    await act(async () => fail(new TypeError('Network request failed')));
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(title()).toBeTruthy();

    let answer: (data: MilitaryData) => void = () => undefined;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    fireEvent.press(retry);
    fireEvent.press(retry);
    expect(await screen.findByText('Carregando tropas...')).toBeTruthy();
    expect(title()).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(request).toHaveBeenCalledTimes(2);

    await act(async () => answer(military(unit('militia', 340))));
    expect(await screen.findByText('6.800')).toBeTruthy();
    expect(title()).toBeTruthy();
  });

  it('retries a first load paused by the lack of connection', async () => {
    onlineManager.setOnline(false);
    request.mockRejectedValue(new TypeError('Network request failed'));
    client = new QueryClient({
      defaultOptions: { queries: { retry: 2, retryDelay: 20, gcTime: Infinity } },
    });
    render(
      <QueryClientProvider client={client}>
        <MilitaryScreen />
      </QueryClientProvider>,
    );
    const retry = await screen.findByText('Tentar novamente');
    expect(client.getQueryState(['game', 'military'])?.fetchStatus).toBe('paused');

    request.mockResolvedValue(military(unit('militia', 340)));
    fireEvent.press(retry);
    expect(await screen.findByText('6.800')).toBeTruthy();
  });

  it('asks again on focus only once the data is older than the stale time', async () => {
    request.mockResolvedValue(military(unit('militia', 340)));
    open();
    await screen.findByText('6.800');
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => mockFocus());
    expect(request).toHaveBeenCalledTimes(1);

    const later = Date.now() + 31_000;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    request.mockResolvedValue(military(unit('militia', 341)));
    await act(async () => mockFocus());
    expect(await screen.findByText('6.820')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
