import React from 'react';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CityData, ErrorCode } from '@castleroyale/contracts';

import {
  ApiError,
  apiRequest,
  NetworkError,
  UnexpectedResponseError,
} from '../src/api/client';
import { useCityQuery } from '../src/features/city/api/useCityQuery';
import { CityScene } from '../src/features/city/components/CityScene';
import { useCitySelectionStore } from '../src/features/city/state/citySelectionStore';

// An upgrade whose fate is unknown, with the real order and the real city query.
// The sheet covers the queue strip, so it has to show the queue itself.

// See city-scene.test.tsx.
configure({ defaultIncludeHiddenElements: true });

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { __esModule: true, default: View, BottomSheetScrollView: View };
});
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const orders = () => request.mock.calls.filter(([, init]) => init?.method === 'POST');
const reads = () => request.mock.calls.filter(([path]) => path === '/game/city');

const CITY_KEY = ['game', 'city'];
const NOTHING = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
const PLENTY = { food: 900, wood: 900, stone: 900, iron: 900, gold: 900 };

function cityWith(...underConstruction: string[]): CityData {
  return {
    city: { id: 'c', name_key: 'city.starter_name', x: 1, y: 2 },
    resources: { current: PLENTY, capacity: PLENTY, rate: NOTHING },
    slots: ['barracks', 'farm', 'marketplace'].map((code) => ({
      slot: code,
      status: 'occupied',
      building: {
        slot: code,
        code,
        name_key: `buildings.${code}`,
        category: 'economy',
        level: 1,
        max_level: 3,
        next_level_cost: { ...NOTHING, wood: 100 },
        build_time_seconds: 35,
      },
    })),
    constructions: underConstruction.map((code) => ({
      id: code,
      building_code: code,
      from_level: 1,
      target_level: 2,
      started_at: new Date().toISOString(),
      finishes_at: new Date(Date.now() + 600_000).toISOString(),
    })),
    queue_limit: 4,
    server_time: new Date().toISOString(),
  } as unknown as CityData;
}

function Screen() {
  const { data, dataUpdatedAt } = useCityQuery();
  if (!data) return null;
  return (
    <CityScene city={data} receivedAt={dataUpdatedAt} isRefreshing={false} onRefresh={jest.fn()} />
  );
}

let client: QueryClient;
let answer: { resolve: (city: CityData) => void; reject: (error: Error) => void };

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  });
  useCitySelectionStore.setState({ selectedSlot: 'barracks' });
});
afterEach(() => client.clear());

/** Sends the order for the barracks, fails it, and leaves the reread under way. */
async function failOrder(error: Error) {
  request.mockReset();
  request.mockImplementation((_path, init) =>
    init?.method === 'POST' ? Promise.reject(error) : Promise.resolve(cityWith('farm')),
  );
  render(
    <QueryClientProvider client={client}>
      <Screen />
    </QueryClientProvider>,
  );
  const button = await screen.findByRole('button', { name: /^Melhorar / });
  expect(queue()).toBeNull();

  request.mockImplementation((_path, init) =>
    init?.method === 'POST'
      ? Promise.reject(error)
      : new Promise((resolve, reject) => (answer = { resolve, reject })),
  );
  await act(async () => fireEvent.press(button));
  await screen.findByRole('alert');
}

const queue = () => screen.queryByTestId('sheet-queue');
/** Answers the reread and waits for the strip behind the sheet to show it. */
async function reread(...underConstruction: string[]) {
  await act(async () => answer.resolve(cityWith(...underConstruction)));
  const strip = within(screen.getByTestId('city-queue'));
  await strip.findByText(`${underConstruction.length} de 4 vagas em uso`);
}

const LOST = new NetworkError('x');

it.each([
  ['no answer', LOST],
  ['a gateway page', new UnexpectedResponseError(502)],
])('shows the queue the server has once the city is reread after %s', async (_case, error) => {
  await failOrder(error);
  // Under way: the queue on hand is from before the order.
  expect(queue()).toBeNull();
  expect(reads()).toHaveLength(2);

  await reread('farm', 'marketplace');

  const shown = within(queue()!);
  expect(shown.getByText('Fila de construção')).toBeTruthy();
  expect(shown.getByText('2 de 4 vagas em uso')).toBeTruthy();
  expect(shown.getByText('Fazenda · Mercado')).toBeTruthy();
  expect(queue()!.props['accessibilityLabel']).toBe(
    'Fila de construção: 2 de 4 vagas em uso. Fazenda, em construção. Mercado, em construção',
  );
  // Read only, and one announcement: the alert that sends the player to it.
  expect(shown.queryByRole('button')).toBeNull();
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(queue()!.props['accessibilityLiveRegion']).toBeUndefined();
  // One order, one reread.
  expect(orders()).toHaveLength(1);
  expect(reads()).toHaveLength(2);
});

it('says the queue is empty without naming anything', async () => {
  await failOrder(LOST);
  await reread();

  expect(within(queue()!).getByText('0 de 4 vagas em uso')).toBeTruthy();
  expect(queue()!.props['accessibilityLabel']).toBe('Fila de construção: 0 de 4 vagas em uso');
});

it('does not pass the old queue for the current one when the reread fails', async () => {
  await failOrder(LOST);
  await act(async () => answer.reject(LOST));
  await waitFor(() => expect(client.getQueryState(CITY_KEY)?.status).toBe('error'));

  expect(screen.getByRole('alert')).toBeTruthy();
  expect(queue()).toBeNull();
  expect(orders()).toHaveLength(1);
  expect(reads()).toHaveLength(2);

  // The next periodic reading settles it.
  await act(async () => void client.refetchQueries({ queryKey: CITY_KEY }));
  expect(queue()).toBeNull();
  await reread('farm', 'marketplace');
  expect(within(queue()!).getByText('Fazenda · Mercado')).toBeTruthy();
});

it('leaves the queue out of a refusal, which is not in doubt', async () => {
  const body = { error: { code: 'INSUFFICIENT_RESOURCES' as ErrorCode, message: 'x', retryable: false } };
  await failOrder(new ApiError(409, body));
  await reread('farm', 'marketplace');

  expect(screen.getByText('A ordem não foi aceita.')).toBeTruthy();
  expect(queue()).toBeNull();
});

it('drops the doubt and the queue when the reread shows the building under construction', async () => {
  await failOrder(LOST);
  await reread('farm', 'barracks');

  expect(screen.queryByRole('alert')).toBeNull();
  expect(queue()).toBeNull();
  expect(screen.getByText('Melhorando para o nível 2')).toBeTruthy();
});
