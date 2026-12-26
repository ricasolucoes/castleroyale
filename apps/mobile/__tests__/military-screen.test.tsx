import React from 'react';
import { Dimensions, Image, ScrollView, StyleSheet, type TextStyle } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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
    expect(screen.getByText('O jogo ainda não tem treino de tropas.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  describe('by screen', () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const openOn = async (width: number, height: number, scale = 1, fontScale = 1) => {
      const size = { width, height, scale, fontScale };
      Dimensions.set({ window: size, screen: size });
      request.mockResolvedValue(military(unit('militia', 340)));
      open();
      await screen.findByText('6.800');
    };
    const flat = (style: unknown) => StyleSheet.flatten(style as TextStyle);
    const powerSize = () => flat(screen.getByText('6.800').props['style']).fontSize;
    const guard = () => flat(screen.UNSAFE_getAllByType(Image)
      .find((image) => !image.props['testID'])!.props['style']);
    const HIDDEN = { includeHiddenElements: true };
    const giveRoom = (width: number, height: number) =>
      fireEvent(screen.getByTestId('garrison-guard', HIDDEN), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width, height } },
      });
    const maxWidth = () =>
      flat(screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle']).maxWidth;
    afterEach(() => act(() => Dimensions.set(initial)));

    it.each([
      [320, 1, 1_250_000, '25.000.000', 'column-reverse'],
      [360, 1, 1_250_000, '25.000.000', 'column-reverse'],
      [360, 2, 340, '6.800', 'column-reverse'],
      [360, 1, 340, '6.800', 'row'],
    ] as const)('fits the power at width %i, scale %i and quantity %i', async (width, fontScale, count, power, direction) => {
      const size = { width, height: 800, scale: 1, fontScale };
      Dimensions.set({ window: size, screen: size });
      request.mockResolvedValue(military(unit('militia', count)));
      open();
      await screen.findByText(power);
      expect(flat(screen.getByTestId('garrison-summary').props['style']).flexDirection).toBe(direction);
      const backdrop = screen.getByTestId('garrison-barracks', HIDDEN);
      expect(backdrop.props['aria-hidden']).toBe(true);
      expect(flat(backdrop.props['style']).position).toBe('absolute');
    });

    it.each([
      ['a phone', 360, 800],
      ['a phone on its side', 915, 412],
    ])('is one reading column on %s', async (_name, width, height) => {
      await openOn(width, height);
      expect(maxWidth()).toBe(576);
      expect(powerSize()).toBe(32);
      expect(guard()).toMatchObject(
        height > width ? { width: 96, height: 144 } : { width: 64, height: 96 },
      );
      expect(screen.queryByTestId('garrison-columns')).toBeNull();
    });

    it('goes from edge to edge on a tablet, with a larger power and the guard above the numbers', async () => {
      await openOn(820, 1180);
      expect(maxWidth()).toBeUndefined();
      expect(powerSize()).toBe(48);
      expect(screen.getByTestId('garrison-columns')).toBeTruthy();
      const order = screen
        .getAllByTestId(/^garrison-/, HIDDEN)
        .map((block) => block.props['testID'] as string);
      expect(order).toEqual(['garrison-guard', 'garrison-columns']);
      // The same side padding as the card beside it.
      const row = screen.UNSAFE_getAllByProps({ role: 'listitem' })[0]!;
      expect(flat(row.props['style'])).toMatchObject({ paddingHorizontal: 12 });
    });

    it.each([
      ['beside the troops', 1, 'row'],
      ['above the troops with larger system text', 2, 'column'],
    ])('puts the power %s', async (_name, fontScale, direction) => {
      await openOn(820, 1180, 1, fontScale);
      const columns = screen.getByTestId('garrison-columns');
      expect(flat(columns.props['style']).flexDirection).toBe(direction);
      expect(within(columns).getByText('6.800')).toBeTruthy();
      expect(within(columns).getByText('340 unidades')).toBeTruthy();
    });

    it.each([
      ['as tall as a lone unit', 1, undefined],
      ['at its own height beside several', 2, 'flex-start'],
    ])('keeps the power card %s', async (_name, count, alignItems) => {
      const size = { width: 820, height: 1180, scale: 1, fontScale: 1 };
      Dimensions.set({ window: size, screen: size });
      request.mockResolvedValue(
        military(...Array.from({ length: count }, (_, index) => unit(`u${index}`, 1))),
      );
      open();
      const columns = await screen.findByTestId('garrison-columns');
      expect(flat(columns.props['style']).alignItems).toBe(alignItems);
    });

    it('stands the guard on the end of the room it is given', async () => {
      await openOn(820, 1180);
      giveRoom(424, 780);
      const scenery = screen.getByTestId('garrison-guard-backdrop', HIDDEN);
      expect(scenery.props['resizeMode']).toBe('cover');
      expect(flat(scenery.props['style']).position).toBe('absolute');
      const { top, height, width } = guard() as Record<string, number>;
      // The drawing, without the file's margins, takes the whole width.
      expect(width! * ((974 - 94) / 1024)).toBeCloseTo(424);
      expect(top! + height! * (1520 / 1536)).toBeCloseTo(780);
    });

    it("never draws the guard past the artwork's own pixels", async () => {
      await openOn(1600, 2560, 3);
      giveRoom(2000, 2000);
      expect(guard().width).toBeCloseTo(1024 / 3);
    });

    it('drops the guard where the text leaves no room, and hides it from the reader', async () => {
      await openOn(820, 1180);
      giveRoom(424, 95);
      expect(screen.UNSAFE_queryByType(Image)).toBeNull();
      expect(screen.queryByTestId('garrison-guard')).toBeNull();
    });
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
    expect(screen.getByText('O jogo ainda não tem treino de tropas.')).toBeTruthy();
    expect(screen.queryByText('Milícia')).toBeNull();
  });

  it('keeps the troops on screen when a refresh fails, and recovers on demand', async () => {
    request.mockResolvedValueOnce(military(unit('militia', 340)));
    open();
    await screen.findByText('6.800');

    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await refetch();
    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();
    expect(screen.getByText('As tropas podem ter mudado.')).toBeTruthy();
    expect(screen.getByText('6.800')).toBeTruthy();

    request.mockResolvedValueOnce(military(unit('militia', 341)));
    fireEvent.press(screen.getByText('Atualizar'));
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
      await screen.findByText('Erro no servidor'),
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
    expect(
      await screen.findByRole('button', { name: 'Tentar novamente', busy: true }),
    ).toBeTruthy();
    expect(screen.queryByText('Carregando tropas...')).toBeNull();
    expect(title()).toBeTruthy();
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
