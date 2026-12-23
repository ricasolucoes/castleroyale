import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

import WorldScreen from '../app/(tabs)/world';
import { useCameraStore } from '../src/features/world/state/cameraStore';

const mockWorldQuery = jest.fn();
const mockViewportQuery = jest.fn();
const mockWorldMap = jest.fn();

jest.mock('@tanstack/react-query', () => ({ useQuery: () => mockWorldQuery() }));
jest.mock('../src/features/world/data/useWorldViewport', () => ({
  useWorldViewport: () => mockViewportQuery(),
}));
jest.mock('../src/api/client', () => ({ ApiError: class ApiError extends Error {}, apiRequest: jest.fn() }));
jest.mock('../src/features/world/components/WorldMap', () => ({
  WorldMap: (props: Record<string, unknown>) => {
    mockWorldMap(props);
    return null;
  },
}));
jest.mock('../src/features/world/components/WorldTileDetailSheet', () => ({
  WorldTileDetailSheet: ({ open, distance }: { open: boolean; distance: number | null }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return open ? <Text>{`sheet distance ${distance}`}</Text> : null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const city = { id: 'c', name_key: 'city.starter_name', x: 24, y: 18, is_player_city: true };
const world = {
  world: { id: 'w', name: 'Aurora' },
  center: { x: 24, y: 18 },
  radius: 4,
  cities: [city],
};
const tile = { id: 't', region_id: 'r', x: 22, y: 17, terrain: 'hills' };
const refetch = jest.fn();

function viewport(state: Record<string, unknown>) {
  mockViewportQuery.mockReturnValue({
    data: undefined,
    error: null,
    isPending: false,
    isError: false,
    isFetching: false,
    isRefetching: false,
    refetch,
    ...state,
  });
}
const loaded = (tiles: unknown[], cacheStatus = 'fresh') => ({ data: { viewport: { tiles }, cacheStatus } });

describe('world screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => useCameraStore.getState().clearSelection());
    mockWorldQuery.mockReturnValue({ data: world, isPending: false, error: null });
  });

  it('says it is loading while the terrain has not arrived', () => {
    viewport({ isPending: true });
    const { getByText } = render(<WorldScreen />);
    expect(getByText('world.loading')).toBeTruthy();
    expect(mockWorldMap).not.toHaveBeenCalled();
  });

  it('offers a retry when only the terrain fails', () => {
    viewport({ isError: true, error: new Error('offline') });
    const { getByText } = render(<WorldScreen />);
    expect(getByText('world.map_error')).toBeTruthy();
    expect(getByText('errors.network')).toBeTruthy();
    fireEvent.press(getByText('common.retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('explains an answer without terrain, and opens no sheet over it', () => {
    act(() => useCameraStore.getState().selectCoordinate(22, 17));
    viewport(loaded([]));
    const { getByText, queryByText } = render(<WorldScreen />);
    expect(getByText('world.map_empty')).toBeTruthy();
    expect(queryByText(/^sheet/)).toBeNull();
    fireEvent.press(getByText('world.refresh'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps a saved map on screen, marked as possibly out of date', () => {
    viewport(loaded([tile], 'stale'));
    const { getByText } = render(<WorldScreen />);
    expect(mockWorldMap).toHaveBeenCalled();
    expect(getByText('world.sync_stale')).toBeTruthy();
  });

  it('gives the sheet the distance and holds the map bounds stable', () => {
    viewport(loaded([tile]));
    const { getByText } = render(<WorldScreen />);
    act(() => useCameraStore.getState().selectCoordinate(22, 17));
    expect(getByText('sheet distance 2')).toBeTruthy();

    const bounds = mockWorldMap.mock.calls.map(([props]) => props.bounds);
    expect(bounds.length).toBeGreaterThan(1);
    expect(new Set(bounds).size).toBe(1);
  });
});
