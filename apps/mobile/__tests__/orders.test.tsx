import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CitySlot, ErrorCode, ResourceBundle, Technology } from '@castleroyale/contracts';

import {
  ApiError,
  apiRequest,
  NetworkError,
  REQUEST_TIMEOUT_MS,
  UnexpectedResponseError,
} from '../src/api/client';
import { CitySlotDetailSheet } from '../src/features/city/components/CitySlotDetailSheet';
import { TechnologyDetailSheet } from '../src/features/technology/components/TechnologyDetailSheet';

// The two orders a player gives from a sheet, with the real mutation behind them.

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    BottomSheetScrollView: View,
  };
});
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const orders = () => request.mock.calls.filter(([, init]) => init?.method === 'POST');
const setOnLine = (onLine: boolean | undefined) =>
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
const apiError = (status: number, code: ErrorCode) =>
  new ApiError(status, { error: { code, message: 'x', retryable: false } });

const UNCONFIRMED = 'A ordem pode ter chegado. Confira a fila antes de repetir.';
const RESOURCES = { food: 900, wood: 900, stone: 900, iron: 900, gold: 900 } as ResourceBundle;
const COST = { food: 0, wood: 100, stone: 0, iron: 0, gold: 0 };

type SheetState = { code?: string; open?: boolean; started?: boolean };
const timing = () => ({
  target_level: 2,
  started_at: new Date().toISOString(),
  finishes_at: new Date(Date.now() + 60_000).toISOString(),
});

function BuildingSheet({ code = 'farm', open = true, started = false }: SheetState) {
  const slot = {
    slot: code,
    status: 'occupied',
    building: {
      slot: code,
      code,
      name_key: `buildings.${code}`,
      category: 'economy',
      level: 1,
      max_level: 3,
      next_level_cost: COST,
      build_time_seconds: 20,
    },
  } as unknown as CitySlot;
  return (
    <CitySlotDetailSheet
      slot={open ? slot : null}
      construction={started ? { id: 'o', building_code: code, from_level: 1, ...timing() } : null}
      clockSkewMs={0}
      resources={RESOURCES}
      activeConstructions={0}
      queueLimit={4}
      open={open}
      onClose={jest.fn()}
      onConstructionFinish={jest.fn()}
    />
  );
}

function ResearchSheet({ code = 'agriculture', open = true, started = false }: SheetState) {
  const technology = {
    code,
    name_key: `technologies.${code}`,
    description_key: `technologies.${code}_desc`,
    category: 'economy',
    tier: 1,
    prerequisites: [],
    level: 1,
    max_level: 3,
    state: 'available',
    next_level: { cost: COST, research_time_seconds: 30, effects: [] },
  } as unknown as Technology;
  return (
    <TechnologyDetailSheet
      technology={open ? technology : null}
      technologyByCode={new Map([[code, technology]])}
      activeResearch={started ? { technology_code: code, ...timing() } : null}
      clockSkewMs={0}
      resources={RESOURCES}
      open={open}
      onClose={jest.fn()}
    />
  );
}

/** What the browser tells the app about the connection. The test's window has no events. */
const connection = {
  listeners: new Map<string, Set<() => void>>(),
  real: {
    addEventListener: Object.getOwnPropertyDescriptor(globalThis.window, 'addEventListener'),
    removeEventListener: Object.getOwnPropertyDescriptor(globalThis.window, 'removeEventListener'),
  },
  install() {
    this.listeners.clear();
    const { listeners } = this;
    Object.defineProperty(globalThis.window, 'addEventListener', {
      configurable: true,
      value: (type: string, listener: () => void) =>
        listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
    });
    Object.defineProperty(globalThis.window, 'removeEventListener', {
      configurable: true,
      value: (type: string, listener: () => void) => listeners.get(type)?.delete(listener),
    });
  },
  restore() {
    for (const [key, real] of Object.entries(this.real)) {
      if (real) Object.defineProperty(globalThis.window, key, real);
      else Reflect.deleteProperty(globalThis.window, key);
    }
  },
  report(onLine: boolean) {
    act(() => {
      setOnLine(onLine);
      this.listeners.get(onLine ? 'online' : 'offline')?.forEach((listener) => listener());
    });
  },
};

let client: QueryClient;
beforeEach(() => {
  connection.install();
  request.mockReset();
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});
afterEach(() => {
  act(() => onlineManager.setOnline(true));
  connection.restore();
  setOnLine(undefined);
  client.clear();
});

describe.each([
  { sheet: 'building', Sheet: BuildingSheet, key: 'city', cta: /^Melhorar /, busy: 'Iniciando...', other: 'quarry', offlineReason: 'Conecte-se à internet para melhorar.' },
  { sheet: 'research', Sheet: ResearchSheet, key: 'technology', cta: /^Pesquisar /, busy: 'Iniciando...', other: 'mining', offlineReason: 'Conecte-se à internet para pesquisar.' },
])('a $sheet order', ({ Sheet, key, cta, busy, other, offlineReason }) => {
  const at = (props: SheetState = {}) => (
    <QueryClientProvider client={client}>
      <Sheet {...props} />
    </QueryClientProvider>
  );
  const button = () => screen.getByRole('button', { name: cta });
  /** What stands in its place while the order is in doubt. */
  const refresh = () => {
    expect(screen.queryByRole('button', { name: cta })).toBeNull();
    return screen.getByRole('button', { name: 'Conferir a fila' });
  };

  async function fail(error: unknown, beforePress = () => {}) {
    const view = render(at());
    beforePress();
    request.mockRejectedValueOnce(error);
    await act(async () => fireEvent.press(button()));
    await screen.findByRole('alert');
    return view;
  }

  it('fails at once without a connection, and is not sent on reconnection', async () => {
    onlineManager.setOnline(false);
    // The press comes before the sheet hears of it.
    await fail(new NetworkError('x'), () => setOnLine(false));

    expect(screen.getByText('Sem conexão com a internet. Conecte-se e tente novamente.')).toBeTruthy();
    expect(screen.getByText('A ordem não foi enviada.')).toBeTruthy();
    // That is the reason, already: it is not said twice.
    expect(button()).toBeDisabled();
    expect(screen.queryByText(offlineReason)).toBeNull();
    expect(screen.queryByText(busy)).toBeNull();
    expect(orders()).toHaveLength(1);

    connection.report(true);
    await act(async () => onlineManager.setOnline(true));
    expect(button()).toBeEnabled();
    expect(orders()).toHaveLength(1);
    // The connection is back, but that is still why this order failed.
    expect(screen.getByText('A ordem não foi enviada.')).toBeTruthy();
  });

  it.each([
    ['no answer', new NetworkError('x'), 'Não houve resposta do servidor.', UNCONFIRMED],
    ['the deadline', new NetworkError('x', { timedOut: true }), 'Não houve resposta do servidor.', UNCONFIRMED],
    ['a gateway page', new UnexpectedResponseError(502), 'Erro no servidor.', UNCONFIRMED],
    ['a server failure', apiError(500, 'SERVER_ERROR'), 'Erro no servidor.', UNCONFIRMED],
    ['a refusal', apiError(409, 'INSUFFICIENT_RESOURCES'), 'Recursos insuficientes.', 'A ordem não foi aceita.'],
  ])('says why it failed after %s, and what became of it', async (_case, error, cause, outcome) => {
    await fail(error);

    expect(screen.getByText(cause)).toBeTruthy();
    expect(screen.getByText(outcome)).toBeTruthy();
    // Nothing was reread here, so only a refusal can be sent again.
    expect(outcome === UNCONFIRMED ? refresh() : button()).toBeEnabled();
  });

  it('waits for the connection with the reason, and comes back with it', async () => {
    render(at());
    expect(button()).toBeEnabled();
    expect(screen.queryByText(offlineReason)).toBeNull();

    connection.report(false);
    expect(button()).toBeDisabled();
    expect(button().props['accessibilityHint']).toBe(offlineReason);
    expect(screen.getByText(offlineReason)).toBeTruthy();
    fireEvent.press(button());
    expect(orders()).toHaveLength(0);

    connection.report(true);
    expect(button()).toBeEnabled();
    expect(screen.queryByText(offlineReason)).toBeNull();
  });

  it('keeps a failure of another cause beside the reason, and after the connection is back', async () => {
    await fail(apiError(409, 'INSUFFICIENT_RESOURCES'));
    connection.report(false);
    expect(screen.getByText('A ordem não foi aceita.')).toBeTruthy();
    expect(screen.getByText(offlineReason)).toBeTruthy();
    connection.report(true);
    expect(screen.getByText('A ordem não foi aceita.')).toBeTruthy();
    expect(screen.queryByText(offlineReason)).toBeNull();
    expect(button()).toBeEnabled();
  });

  it('holds back the check of the queue in the same way', async () => {
    const reason = 'Conecte-se à internet para conferir a fila.';
    await fail(new NetworkError('x'));
    expect(refresh()).toBeEnabled();
    connection.report(false);
    expect(refresh()).toBeDisabled();
    expect(screen.getByText(reason)).toBeTruthy();
    connection.report(true);
    expect(refresh()).toBeEnabled();
    expect(screen.queryByText(reason)).toBeNull();
  });

  it('does not say it was not sent when the connection dropped afterwards', async () => {
    render(at());
    let drop: (error: Error) => void = () => undefined;
    request.mockReturnValueOnce(new Promise((_resolve, reject) => (drop = reject)));
    await act(async () => fireEvent.press(button()));
    expect(await screen.findByText(busy)).toBeTruthy();

    setOnLine(false);
    await act(async () => drop(new NetworkError('x')));
    expect(await screen.findByText(UNCONFIRMED)).toBeTruthy();
    expect(screen.getByText('Sem conexão com a internet.')).toBeTruthy();
    expect(refresh()).toBeDisabled();
    expect(screen.queryByText(/^Conecte-se/)).toBeNull();
  });

  it('stops waiting for a server that never answers', async () => {
    const realFetch = global.fetch;
    const silent = jest.fn(() => new Promise(() => undefined));
    global.fetch = silent as unknown as typeof fetch;
    jest.useFakeTimers();
    try {
      render(at());
      request.mockImplementationOnce(jest.requireActual('../src/api/client').apiRequest);
      fireEvent.press(button());
      await act(async () => jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1_000));
      expect(silent).toHaveBeenCalledTimes(1);
      expect(screen.getByText(busy)).toBeTruthy();

      await act(async () => jest.advanceTimersByTimeAsync(2_000));
      expect(screen.queryByText(busy)).toBeNull();
      expect(refresh()).toBeEnabled();
      expect(screen.getByText('Não houve resposta do servidor.')).toBeTruthy();
      expect(screen.getByText(UNCONFIRMED)).toBeTruthy();
      expect(silent).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      global.fetch = realFetch;
    }
  });

  it('is reported without waiting for the reread, and survives it', async () => {
    let answer: (data: unknown) => void = () => undefined;
    const reread = jest.fn(() => new Promise((resolve) => (answer = resolve)));
    client.setQueryData(['game', key], 'old');
    client.setQueryDefaults(['game', key], { queryFn: reread, staleTime: Infinity });
    const observed = client.getQueryCache().find({ queryKey: ['game', key] })!;
    const stop = new (jest.requireActual('@tanstack/react-query').QueryObserver)(client, {
      queryKey: ['game', key],
    }).subscribe(() => undefined);

    await fail(new NetworkError('x'));
    expect(reread).toHaveBeenCalledTimes(1);
    expect(observed.state.fetchStatus).toBe('fetching');
    expect(refresh()).toBeBusy();

    await act(async () => answer('new'));
    expect(observed.state.data).toBe('new');
    expect(screen.getByRole('alert')).toBeTruthy();
    stop();
  });

  it('drops the doubt once the reread shows the work under way', async () => {
    const view = await fail(new NetworkError('x'));
    view.rerender(at({ started: true }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not carry the failure to another item, nor back to this one', async () => {
    const view = await fail(apiError(409, 'INSUFFICIENT_RESOURCES'));

    view.rerender(at({ code: other }));
    expect(screen.queryByRole('alert')).toBeNull();
    view.rerender(at());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not keep the failure for the next time the sheet opens', async () => {
    const view = await fail(apiError(409, 'INSUFFICIENT_RESOURCES'));

    view.rerender(at({ open: false }));
    view.rerender(at());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

it('shows the research button at work until the answer comes', async () => {
  render(
    <QueryClientProvider client={client}>
      <ResearchSheet />
    </QueryClientProvider>,
  );
  const button = () => screen.getByRole('button', { name: /^Pesquisar / });
  let refuse: (error: Error) => void = () => undefined;
  request.mockReturnValueOnce(new Promise((_resolve, reject) => (refuse = reject)));
  expect(button()).not.toBeBusy();
  await act(async () => fireEvent.press(button()));
  await waitFor(() => expect(button()).toBeBusy());
  expect(button()).toBeDisabled();

  await act(async () => refuse(new NetworkError('x')));
  const refresh = await screen.findByRole('button', { name: 'Conferir a fila' });
  expect(refresh).toBeEnabled();
  expect(refresh).not.toBeBusy();
});
