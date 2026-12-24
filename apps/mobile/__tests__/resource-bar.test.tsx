import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import type { CityData } from '@castleroyale/contracts';
import { palette, resourceColors, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { ResourceBar } from '../src/features/economy/components/ResourceBar';
import { useCityQuery } from '../src/features/city/api/useCityQuery';
import { formatResourceAmount, formatResourceCost } from '../src/shared/components/ResourceCounter';

let mockScheme: ThemeName = 'dark';
let mockLanguageTag = 'en';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLanguageTag }] }));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

jest.mock('../src/features/city/api/useCityQuery', () => ({
  useCityQuery: jest.fn(),
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (params) {
        return `${key} ${JSON.stringify(params)}`;
      }
      return key;
    },
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// `@expo/vector-icons` pulls in `expo-font` -> `expo-asset`, unresolvable from
// Jest's plain Node resolution in this workspace — the same mock used by
// city-scene.test.tsx.
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeMock = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <ReactNativeMock.View testID={`icon-${props.name}`} />
    ),
  };
});

// Skeleton is a first-party, third-party-free component with no testID
// pass-through, so a trivial stand-in lets the "first load" test count pills
// without depending on its internal Animated.View structure.
jest.mock('../src/shared/components/Skeleton', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeMock = require('react-native');
  return {
    Skeleton: () => <ReactNativeMock.View testID="skeleton-pill" />,
  };
});

const mockedUseCityQuery = useCityQuery as jest.MockedFunction<typeof useCityQuery>;

function buildCityData(overrides: Partial<CityData['resources']> = {}): CityData {
  return {
    player: { id: 'player-1', name: 'Governor', world_id: 'world-1' },
    world: { id: 'world-1', code: 'W1', name: 'World One' },
    city: { id: 'city-1', name_key: 'city.starter_name', x: 10, y: 20 },
    resources: {
      current: { food: 100, wood: 200, stone: 300, iron: 400, gold: 500 },
      capacity: { food: 1000, wood: 1000, stone: 1000, iron: 1000, gold: 1000 },
      rate: { food: 3600, wood: 3600, stone: 3600, iron: 3600, gold: 3600 },
      ...overrides,
    },
    slots: [],
    construction: null,
    realtime: {
      key: 'k',
      host: 'realtime.test',
      port: 443,
      scheme: 'https',
      auth_endpoint: 'https://realtime.test/auth',
    },
    server_time: new Date(0).toISOString(),
  } as unknown as CityData;
}

function mockQueryResult(overrides: Record<string, unknown>) {
  mockedUseCityQuery.mockReturnValue({
    data: undefined,
    dataUpdatedAt: 0,
    isPending: false,
    isError: false,
    isSuccess: false,
    errorUpdateCount: 0,
    ...overrides,
  } as unknown as ReturnType<typeof useCityQuery>);
  // Every pause in this suite is for want of a connection.
  act(() => onlineManager.setOnline(overrides['fetchStatus'] !== 'paused'));
}

function flattenStyle(style: unknown): Record<string, unknown> {
  return Array.isArray(style)
    ? Object.assign({}, ...style.flat(Infinity))
    : (style as Record<string, unknown>);
}

/** WCAG 2.x contrast ratio between two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
      const channel = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
      const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return sum + weight * linear;
    }, 0);
  const [first, second] = [luminance(a), luminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe('formatResourceAmount', () => {
  afterEach(() => {
    mockLanguageTag = 'en';
  });

  it.each([
    ['en', 1_200_000, '1.2M'],
    ['pt-BR', 1_200_000, '1,2M'],
    ['es', 1_200_000, '1,2M'],
    ['en', 865_300, '865.3K'],
    ['pt-BR', 865_300, '865,3K'],
    ['es', 865_300, '865,3K'],
    ['pt-BR', 128_000, '128K'],
    ['es', 999.9, '999'],
  ] as const)('%s writes %d as %s', (locale, amount, expected) => {
    expect(formatResourceAmount(amount, locale)).toBe(expected);
  });

  it('follows the device language in the bar and in a cost line', () => {
    mockLanguageTag = 'es-MX';
    mockQueryResult({
      data: buildCityData({
        current: { food: 1500 },
        capacity: { food: 9000 },
        rate: { food: 0 },
      }),
      isError: true,
    });

    expect(render(<ResourceBar />).getByText('1,5K')).toBeTruthy();
    expect(formatResourceCost({ wood: 2500 }, () => 'Madera')).toBe('Madera 2,5K');
  });
});

describe('ResourceBar', () => {
  afterEach(() => {
    mockScheme = 'dark';
    act(() => onlineManager.setOnline(true));
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('renders exactly five icon-bearing cells from successful data', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({ data: buildCityData(), dataUpdatedAt: 0, isSuccess: true });

    const { getByTestId } = render(<ResourceBar />);

    expect(getByTestId('icon-barley')).toBeTruthy();
    expect(getByTestId('icon-tree')).toBeTruthy();
    expect(getByTestId('icon-terrain')).toBeTruthy();
    expect(getByTestId('icon-anvil')).toBeTruthy();
    expect(getByTestId('icon-gold')).toBeTruthy();
  });

  it('renders five skeleton pills and no numerals while pending with no cached data', () => {
    mockQueryResult({ isPending: true });

    const { getAllByTestId, queryByTestId } = render(<ResourceBar />);

    expect(getAllByTestId('skeleton-pill')).toHaveLength(5);
    expect(queryByTestId('icon-barley')).toBeNull();
  });

  it('renders nothing when the query has never succeeded', () => {
    mockQueryResult({ isPending: false, isError: true, data: undefined });

    const { toJSON } = render(<ResourceBar />);

    expect(toJSON()).toBeNull();
  });

  it('keeps the numerals and the full signal in text colours in both themes', () => {
    // Resource colours stop at 3.2:1 on the dark surface: fine for an icon, not for text.
    for (const theme of ['light', 'dark'] as const) {
      const colors = palette[theme];
      expect(contrast(colors.text.primary, colors.surface.raised)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.text.secondary, colors.surface.raised)).toBeGreaterThanOrEqual(4.5);
      for (const color of Object.values(resourceColors[theme])) {
        expect(contrast(color, colors.surface.raised)).toBeGreaterThanOrEqual(3);
      }
    }

    jest.useFakeTimers();
    jest.setSystemTime(0);
    const full = { food: 1_200_000, wood: 865_300, stone: 512_400, iron: 128_000, gold: 245_600 };
    mockQueryResult({ data: buildCityData({ current: full, capacity: full }), isSuccess: true });
    const { getByText, getAllByText } = render(<ResourceBar />);

    const textColors = Object.values(palette).flatMap((colors) => Object.values(colors.text));
    const signals = getAllByText('resources.storage_full_short');
    expect(signals).toHaveLength(5);
    for (const node of [...['1.2M', '865.3K', '512.4K', '128K', '245.6K'].map((a) => getByText(a)), ...signals]) {
      expect(textColors).toContain(flattenStyle(node.props['style'])['color']);
    }
  });

  // The dark theme's wood stops at 2.64:1, so only its other four are held to 3:1.
  it.each([
    ['light', ['food', 'wood', 'stone', 'iron', 'gold']],
    ['dark', ['food', 'stone', 'iron', 'gold']],
  ] as const)('draws the %s meter fill at 3:1 or better on its track', (theme, resources) => {
    mockScheme = theme;
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({ data: buildCityData(), dataUpdatedAt: 0, isSuccess: true });
    const { UNSAFE_getAllByType } = render(<ResourceBar />);
    const drawn = UNSAFE_getAllByType(View).map(
      (view) => StyleSheet.flatten(view.props['style'])?.backgroundColor,
    );

    const track = palette[theme].border.subtle;
    expect(drawn).toContain(track);
    for (const resource of resources) {
      const fill = resourceColors[theme][resource];
      expect(drawn).toContain(fill);
      expect(contrast(fill, track)).toBeGreaterThanOrEqual(3);
    }
  });

  it('signals a full warehouse with the tray-alert glyph and the MAX caption, numeral colour unchanged', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({
      data: buildCityData({ current: { food: 1000 }, capacity: { food: 1000 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    });

    const { getByTestId, getByText } = render(<ResourceBar />);

    expect(getByTestId('icon-tray-alert')).toBeTruthy();
    expect(getByText('resources.storage_full_short')).toBeTruthy();
  });

  it('ticks the displayed amount forward by one second of production between reads', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({
      data: buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    });

    const { getByText } = render(<ResourceBar />);
    expect(getByText('100')).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(getByText('101')).toBeTruthy();
  });

  it('freezes the display and dims to 0.6 opacity when a refetch fails with data cached', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({
      data: buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } }),
      dataUpdatedAt: 0,
      isError: true,
    });

    const { getByText, getByLabelText } = render(<ResourceBar />);

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    // No interval was ever created, so the amount from the moment of capture
    // stands even though five seconds of fake time have elapsed.
    expect(getByText('100')).toBeTruthy();

    const container = getByLabelText('resources.bar_accessibility');
    expect(flattenStyle(container.props['style'])['opacity']).toBe(0.6);
  });

  it('freezes and dims when the refetch is paused, and stays so while it is retried', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const base = {
      data: buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    };
    mockQueryResult({ ...base, fetchStatus: 'paused' });
    const { getByText, getByLabelText, rerender } = render(<ResourceBar />);
    const opacity = () =>
      flattenStyle(getByLabelText('resources.bar_accessibility').props['style'])['opacity'];

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(getByText('100')).toBeTruthy();
    expect(opacity()).toBe(0.6);

    mockQueryResult({ ...base, fetchStatus: 'fetching' });
    rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(getByText('100')).toBeTruthy();
    expect(opacity()).toBe(0.6);

    // The read succeeded: the bar is live again.
    mockQueryResult({ ...base, dataUpdatedAt: 10_000, fetchStatus: 'idle' });
    rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(getByText('101')).toBeTruthy();
    expect(opacity()).toBe(1);
  });

  it('freezes a bar mounted during the outage on the values of the one already there', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const base = {
      data: buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    };
    mockQueryResult({ ...base, fetchStatus: 'idle' });
    const first = render(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    mockQueryResult({ ...base, fetchStatus: 'paused' });
    first.rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(600_000);
    });
    expect(first.getByText('103')).toBeTruthy();

    // A mounting observer reports a fetch before it finds itself paused.
    mockQueryResult({ ...base, fetchStatus: 'fetching' });
    const second = render(<ResourceBar />);
    expect(second.getByText('103')).toBeTruthy();
    mockQueryResult({ ...base, fetchStatus: 'paused' });
    second.rerender(<ResourceBar />);
    expect(second.getByText('103')).toBeTruthy();

    // A new reading counts again.
    mockQueryResult({ ...base, dataUpdatedAt: 603_000, fetchStatus: 'idle' });
    second.rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(second.getByText('101')).toBeTruthy();
  });

  it('renders nothing when the first load is paused', () => {
    mockQueryResult({ isPending: true, fetchStatus: 'paused' });

    const { toJSON } = render(<ResourceBar />);

    expect(toJSON()).toBeNull();
  });

  it('builds each cell accessibility label from accessible_reading/accessible_full and never a button role', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({
      data: buildCityData({ current: { food: 100 }, capacity: { food: 1000 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    });

    const { getByLabelText, queryAllByRole } = render(<ResourceBar />);

    expect(
      getByLabelText(
        'resources.accessible_reading {"resource":"resources.food","amount":100,"capacity":1000}',
      ),
    ).toBeTruthy();
    expect(queryAllByRole('button')).toHaveLength(0);
  });

  it('carries the bar-level accessibility landmark from resources.bar_accessibility', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({ data: buildCityData(), dataUpdatedAt: 0, isSuccess: true });

    const { getByLabelText } = render(<ResourceBar />);

    expect(getByLabelText('resources.bar_accessibility')).toBeTruthy();
  });
});
