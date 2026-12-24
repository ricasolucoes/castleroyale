import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Technology, TechnologyTreeData } from '@castleroyale/contracts';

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
jest.mock('../src/features/city/api/useCityQuery', () => ({
  useCityQuery: () => ({ data: undefined }),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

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
    expect(screen.getByText('As pesquisas podem estar desatualizadas.')).toBeTruthy();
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
