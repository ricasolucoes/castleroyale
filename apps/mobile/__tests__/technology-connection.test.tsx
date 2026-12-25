import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CityData, Technology, TechnologyTreeData } from '@castleroyale/contracts';

import { apiRequest, UnexpectedResponseError } from '../src/api/client';
import { useTechnologySelectionStore } from '../src/features/technology/state/technologySelectionStore';
import TechnologyTreeScreen from '../app/technology';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: {
      back: () => mockBack(),
      canGoBack: () => mockCanGoBack,
      replace: (path: string) => mockReplace(path),
    },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    BottomSheetScrollView: View,
  };
});
let mockCity: Partial<CityData> | undefined;
jest.mock('../src/features/city/api/useCityQuery', () => ({
  useCityQuery: () => ({ data: mockCity }),
}));
jest.mock('../src/features/economy/components/ResourceBar', () => ({ ResourceBar: () => null }));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const KEY = ['game', 'technology'];
const NO_ANSWER = new TypeError('Network request failed');
const TREE = {
  technologies: [
    {
      code: 'agriculture',
      name_key: 'technologies.agriculture',
      description_key: 'technologies.agriculture_desc',
      category: 'economy',
      tier: 0,
      prerequisites: [],
      level: 3,
      max_level: 3,
      state: 'completed',
      next_level: null,
    } as unknown as Technology,
  ],
  research: null,
  server_time: new Date().toISOString(),
} as unknown as TechnologyTreeData;

let client: QueryClient;
function open(queries: object = { retry: false }) {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, ...queries } } });
  render(
    <QueryClientProvider client={client}>
      <TechnologyTreeScreen />
    </QueryClientProvider>,
  );
}
function expectWayBack() {
  mockBack.mockClear();
  fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
  expect(mockBack).toHaveBeenCalledTimes(1);
}

describe('research without an answer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    request.mockReset();
    mockCanGoBack = true;
    act(() => useTechnologySelectionStore.setState({ selectedTechnology: null }));
  });
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
    client.clear();
  });

  it('keeps the tree and the open sheet when a refresh fails', async () => {
    request.mockResolvedValueOnce(TREE);
    open();
    fireEvent.press(await screen.findByText('Agricultura'));
    expect(screen.getByText('Aumenta a produção de comida.')).toBeTruthy();

    request.mockRejectedValueOnce(NO_ANSWER);
    await act(() => client.refetchQueries({ queryKey: KEY }));

    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();
    expect(screen.getByText('A pesquisa pode ter mudado.')).toBeTruthy();
    expect(screen.getByText('Aumenta a produção de comida.')).toBeTruthy();
    expect(screen.getAllByText('Agricultura')).toHaveLength(2);
    expectWayBack();
  });

  it('does not load forever when the first load is paused', async () => {
    onlineManager.setOnline(false);
    request.mockRejectedValue(NO_ANSWER);
    open({ retry: 2, retryDelay: 20 });
    expect(screen.getByText('Carregando pesquisas...')).toBeTruthy();
    expectWayBack();

    expect(await screen.findByText('Sem conexão')).toBeTruthy();
    expect(client.getQueryState(KEY)?.fetchStatus).toBe('paused');
    expectWayBack();

    request.mockResolvedValue(TREE);
    fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Agricultura')).toBeTruthy();
  });

  it('gives a failed first load a retry and a way back', async () => {
    request.mockRejectedValueOnce(new UnexpectedResponseError(502));
    open();

    expect(await screen.findByText('Erro no servidor. Tente novamente em instantes.')).toBeTruthy();
    expectWayBack();
  });

  it('goes to the city when there is nothing to go back to', async () => {
    mockCanGoBack = false;
    request.mockResolvedValue({ ...TREE, technologies: [] });
    open();
    await screen.findByText('Nenhuma tecnologia disponível ainda.');

    fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/city');
    await waitFor(() => expect(mockBack).not.toHaveBeenCalled());
  });
});

describe('a research whose fate is unknown', () => {
  const PLENTY = { food: 900, wood: 900, stone: 900, iron: 900, gold: 900 };
  const LOST = new UnexpectedResponseError(502);
  let answer: { resolve: (tree: TechnologyTreeData) => void; reject: (error: Error) => void };

  function treeWith(underResearch: string | null): TechnologyTreeData {
    return {
      technologies: ['agriculture', 'mining'].map((code) => ({
        ...TREE.technologies[0],
        code,
        name_key: `technologies.${code}`,
        level: 1,
        state: 'available',
        next_level: { cost: { ...PLENTY, wood: 100 }, research_time_seconds: 30, effects: [] },
      })),
      research: underResearch && {
        technology_code: underResearch,
        target_level: 2,
        started_at: new Date().toISOString(),
        finishes_at: new Date(Date.now() + 600_000).toISOString(),
      },
      server_time: new Date().toISOString(),
    } as unknown as TechnologyTreeData;
  }

  const orders = () => request.mock.calls.filter(([, init]) => init?.method === 'POST');
  const reads = () => request.mock.calls.filter(([path]) => path === '/game/technologies');
  const research = () => screen.queryByRole('button', { name: /^Pesquisar / });
  const refresh = () => screen.queryByRole('button', { name: 'Conferir a fila' });
  const queue = () => screen.queryByTestId('sheet-queue');

  beforeEach(async () => {
    request.mockReset();
    mockCity = { resources: { current: PLENTY } as unknown as CityData['resources'] };
    act(() => useTechnologySelectionStore.setState({ selectedTechnology: null }));
    request.mockResolvedValueOnce(treeWith(null));
    open();
    fireEvent.press(await screen.findByText('Agricultura'));
    request.mockImplementation((_path, init) =>
      init?.method === 'POST'
        ? Promise.reject(LOST)
        : new Promise((resolve, reject) => (answer = { resolve, reject })),
    );
    await act(async () => fireEvent.press(research()!));
    await screen.findByText('A ordem pode ter chegado. Confira a fila antes de repetir.');
  });
  afterEach(() => {
    mockCity = undefined;
    client.clear();
  });

  it('offers it again only once a new reading does not have it', async () => {
    expect(research()).toBeNull();
    expect(refresh()).toBeBusy();
    expect(queue()).toBeNull();
    expect(reads()).toHaveLength(2);

    await act(async () => answer.resolve(treeWith(null)));
    await waitFor(() => expect(research()).toBeEnabled());
    expect(refresh()).toBeNull();
    expect(screen.getByText('A ordem não está na fila.')).toBeTruthy();
    expect(within(queue()!).getByText('Pesquisa')).toBeTruthy();
    expect(within(queue()!).getByText('Vaga de fila disponível')).toBeTruthy();
    expect(orders()).toHaveLength(1);
  });

  it('drops the doubt when the reading has it', async () => {
    await act(async () => answer.resolve(treeWith('agriculture')));
    await screen.findByText('Pesquisando o nível 2');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(research()).toBeNull();
    expect(refresh()).toBeNull();
  });

  it('says the queue is busy when the reading has another one', async () => {
    await act(async () => answer.resolve(treeWith('mining')));
    await waitFor(() => expect(refresh()).toBeNull());
    expect(research()).toBeNull();
    expect(screen.getByRole('button', { name: 'Fila de pesquisa ocupada' })).toBeDisabled();
    expect(screen.getByText('Em pesquisa: Mineração, nível 2')).toBeTruthy();
    expect(queue()).toBeNull();
  });

  it('says the doubt again when the reading the player asks for fails too', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear().mockReturnValue();
    await act(async () => answer.reject(LOST));
    await waitFor(() => expect(refresh()).toBeEnabled());
    announce.mockClear();
    await act(async () => fireEvent.press(refresh()!));
    await act(async () => answer.reject(LOST));
    await waitFor(() => expect(refresh()).toBeEnabled());
    expect(announce).toHaveBeenCalledTimes(1);
    announce.mockRestore();
  });

  it('reads again when asked, once, after a reading that failed', async () => {
    await act(async () => answer.reject(LOST));
    await waitFor(() => expect(refresh()).toBeEnabled());
    expect(research()).toBeNull();
    expect(queue()).toBeNull();

    const button = refresh()!;
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    expect(refresh()).toBeBusy();
    expect(reads()).toHaveLength(3);

    await act(async () => answer.resolve(treeWith(null)));
    await waitFor(() => expect(research()).toBeEnabled());
    expect(orders()).toHaveLength(1);
  });
});

describe('without a connection', () => {
  const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
  const goOffline = () =>
    Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: false });
  afterEach(() => {
    screen.unmount();
    mockCity = undefined;
    client.clear();
    if (realOnLine) Object.defineProperty(globalThis.navigator, 'onLine', realOnLine);
    else Reflect.deleteProperty(globalThis.navigator, 'onLine');
  });

  it.each([
    [true, 'Agricultura, nível 1 de 3, pesquisa disponível', 'Toque em uma tecnologia com a seta para pesquisá-la.'],
    [false, 'Agricultura, nível 1 de 3', 'Conecte-se para pesquisar.'],
  ])('with the device online: %s, reads out %s', async (onLine, label, band) => {
    Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
    const PLENTY = { food: 900, wood: 900, stone: 900, iron: 900, gold: 900 };
    mockCity = { resources: { current: PLENTY } as unknown as CityData['resources'] };
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    request.mockReset().mockResolvedValue({
      ...TREE,
      technologies: [{ ...TREE.technologies[0], level: 1, state: 'available' }],
    });
    open();

    const tree = within(await screen.findByTestId('technology-tree'));
    // Without the arrow the level takes its place, as on a card that never had one.
    expect(tree.queryByTestId('technology-card-arrow') !== null).toBe(onLine);
    const arrows = tree.queryAllByTestId(/^icon-arrow-up/, { includeHiddenElements: true });
    expect(arrows).toHaveLength(onLine ? 1 : 0);
    expect(tree.getByRole('button').props['accessibilityLabel']).toBe(label);
    expect(screen.getByText(band)).toBeTruthy();

    // The notice says it, before any refresh fails, and the sheet keeps its own reason.
    expect(screen.queryByTestId('stale-data-notice') === null).toBe(onLine);
    if (onLine) return;
    const expectNotice = () => {
      expect(screen.getByText('Sem conexão')).toBeTruthy();
      expect(screen.queryByTestId('idle-research')).toBeNull();
      expect(screen.getAllByText(band)).toHaveLength(1);
      expect(screen.queryByText('A pesquisa pode ter mudado.')).toBeNull();
    };
    expectNotice();
    request.mockRejectedValueOnce(NO_ANSWER);
    await act(() => client.refetchQueries({ queryKey: KEY }));
    expectNotice();
    fireEvent.press(tree.getByRole('button'));
    expect(screen.getByText('Conecte-se à internet para pesquisar.')).toBeTruthy();
  });

  const OLD = 'A pesquisa pode ter mudado.';
  const PLENTY = { food: 900, wood: 900, stone: 900, iron: 900, gold: 900 };
  const NOTHING = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };

  function treeAt(level: number, underResearch: string | null = null): TechnologyTreeData {
    return {
      ...TREE,
      technologies: ['agriculture', 'mining'].map((code) => ({
        ...TREE.technologies[0],
        code,
        name_key: `technologies.${code}`,
        level,
        state: level === 3 ? 'completed' : code === underResearch ? 'in_progress' : 'available',
        next_level:
          level === 3 ? null : { cost: { wood: 100 }, research_time_seconds: 30, effects: [] },
      })),
      research: underResearch && {
        technology_code: underResearch,
        target_level: 2,
        started_at: new Date().toISOString(),
        finishes_at: new Date(Date.now() + 600_000).toISOString(),
      },
    } as unknown as TechnologyTreeData;
  }

  async function openThenFail(tree: TechnologyTreeData, current: object, error: Error) {
    mockCity = { resources: { current } as unknown as CityData['resources'] };
    request.mockReset().mockResolvedValueOnce(tree);
    open();
    await screen.findByTestId('technology-tree');
    goOffline();
    request.mockRejectedValueOnce(error);
    await act(() => client.refetchQueries({ queryKey: KEY }));
    return within(await screen.findByTestId('stale-data-notice'));
  }

  it.each([
    ['something to research', treeAt(1), PLENTY, NO_ANSWER, 'Conecte-se para pesquisar.'],
    ['a research under way', treeAt(1, 'agriculture'), PLENTY, NO_ANSWER, OLD],
    ['nothing paid for', treeAt(1), NOTHING, NO_ANSWER, OLD],
    ['nothing left to research', treeAt(3), PLENTY, NO_ANSWER, OLD],
    ['an older failure of the server', treeAt(1), PLENTY, new UnexpectedResponseError(502), 'Conecte-se para pesquisar.'],
  ])('with %s, has one detail on the notice', async (_case, tree, current, error, detail) => {
    const notice = await openThenFail(tree, current, error);
    expect(notice.getByText(detail)).toBeTruthy();
    expect(notice.getByText('Sem conexão')).toBeTruthy();
    expect(screen.queryAllByText(/^(Conecte-se|A pesquisa pode)/)).toHaveLength(1);
  });

  it('says it once while a new attempt runs, the notice keeping its cause', async () => {
    const notice = await openThenFail(treeAt(1), PLENTY, new UnexpectedResponseError(502));

    // The next refresh waits for the connection, with the old answer still in the query.
    act(() => onlineManager.setOnline(false));
    act(() => void client.refetchQueries({ queryKey: KEY }));
    expect(await notice.findByText('Conecte-se para pesquisar.')).toBeTruthy();
    expect(screen.queryAllByText(/^Conecte-se/)).toHaveLength(1);

    // An attempt that starts takes the pause away before it has an answer.
    request.mockReturnValue(new Promise(() => {}));
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(client.getQueryState(KEY)?.fetchStatus).toBe('fetching'));
    expect(notice.getByText('Conecte-se para pesquisar.')).toBeTruthy();
    expect(screen.queryAllByText(/^Conecte-se/)).toHaveLength(1);
  });
});
