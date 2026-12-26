import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { onlineManager } from '@tanstack/react-query';
import type { CityData } from '@castleroyale/contracts';
import { palette, resourceColors, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { ResourceBar } from '../src/features/economy/components/ResourceBar';
import { useCityQuery } from '../src/features/city/api/useCityQuery';
import { formatResourceAmount, formatResourceCost } from '../src/shared/components/ResourceCounter';

let mockScheme: ThemeName = 'dark';
let mockLanguageTag = 'en';

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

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
    MaterialCommunityIcons: (props: { name: string; size: number }) => (
      <ReactNativeMock.View testID={`icon-${props.name}`} style={{ width: props.size }} />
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
    Skeleton: ({ height }: { height: number }) => (
      <ReactNativeMock.View testID="skeleton-pill" style={{ height }} />
    ),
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
    ['pt-BR', 999, '999'],
    ['pt-BR', 1000, '1K'],
    ['pt-BR', 1100, '1,1K'],
    ['pt-BR', 1960, '1,9K'],
    ['en', 1960, '1.9K'],
    ['pt-BR', 2300, '2,3K'],
    ['pt-BR', 12_990, '12,9K'],
    ['pt-BR', 999_950, '999,9K'],
    ['pt-BR', 999_999, '999,9K'],
    ['pt-BR', 1_000_000, '1M'],
    ['pt-BR', 1_999_999, '1,9M'],
  ] as const)('%s writes %d as %s', (locale, amount, expected) => {
    expect(formatResourceAmount(amount, locale)).toBe(expected);
  });

  it('never writes more than there is, and never drops a whole tenth', () => {
    for (const [unit, suffix] of [
      [1000, 'K'],
      [1_000_000, 'M'],
    ] as const) {
      for (let tenths = 10; tenths < 10_000; tenths += 1) {
        const written = `${Math.floor(tenths / 10)}.${tenths % 10}`.replace('.0', '') + suffix;
        expect(formatResourceAmount((tenths * unit) / 10, 'en')).toBe(written);
        expect(formatResourceAmount(((tenths + 1) * unit) / 10 - 1, 'en')).toBe(written);
      }
    }
  });

  it('writes a cost in full, in the language given', () => {
    const cost = { food: 1960, wood: 12_340, stone: 0 };
    expect(formatResourceCost(cost, (resource) => resource, 'pt-BR')).toBe('food 1.960 · wood 12.340');
    expect(formatResourceCost(cost, (resource) => resource, 'en')).toBe('food 1,960 · wood 12,340');
  });

  it('follows the device language in the bar', () => {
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

  it.each(['light', 'dark'] as const)('distinguishes full storage from amounts in %s mode', (scheme) => {
    mockScheme = scheme;
    // Keep amounts legible independently of each resource's icon colour.
    for (const theme of ['light', 'dark'] as const) {
      const colors = palette[theme];
      expect(contrast(colors.text.primary, colors.surface.raised)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.text.secondary, colors.surface.raised)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.warning, colors.surface.raised)).toBeGreaterThanOrEqual(4.5);
      for (const color of Object.values(resourceColors[theme])) {
        expect(contrast(color, colors.surface.raised)).toBeGreaterThanOrEqual(3);
      }
    }

    jest.useFakeTimers();
    jest.setSystemTime(0);
    const full = { food: 1_200_000, wood: 865_300, stone: 512_400, iron: 128_000, gold: 245_600 };
    mockQueryResult({ data: buildCityData({ current: full, capacity: full }), isSuccess: true });
    const { getByText, getAllByText } = render(<ResourceBar />);

    const signals = getAllByText('resources.storage_full_short');
    expect(signals).toHaveLength(5);
    for (const node of signals) {
      expect(flattenStyle(node.props['style'])['color']).toBe(palette[scheme].warning);
    }
    for (const amount of ['1.2M', '865.3K', '512.4K', '128K', '245.6K']) {
      expect(getByText(amount)).toHaveStyle({ color: palette[scheme].text.primary });
    }
  });

  it.each([
    ['light', ['food', 'wood', 'stone', 'iron', 'gold']],
    ['dark', ['food', 'wood', 'stone', 'iron', 'gold']],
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

  it('signals a full warehouse with the MAX caption and a full meter', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    mockQueryResult({
      data: buildCityData({ current: { food: 1000 }, capacity: { food: 1000 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    });

    const { getByText, UNSAFE_getAllByType } = render(<ResourceBar />);

    expect(getByText('resources.storage_full_short')).toBeTruthy();
    const fill = UNSAFE_getAllByType(View)
      .map((view) => StyleSheet.flatten(view.props['style']))
      .find((style) => style?.backgroundColor === resourceColors.dark.food);
    expect(fill).toHaveProperty('width', '100%');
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

  it('freezes the numerals in full colour when a refetch fails, and counts again once one succeeds', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const data = buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } });
    mockQueryResult({ data, dataUpdatedAt: 0, isError: true });

    const { getByText, getByLabelText, rerender } = render(<ResourceBar />);

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    // No interval was ever created, so the amount from the moment of capture
    // stands even though five seconds of fake time have elapsed.
    expect(getByText('100')).toBeTruthy();

    const container = getByLabelText('resources.bar_accessibility');
    expect(flattenStyle(container.props['style'])).not.toHaveProperty('opacity');

    mockQueryResult({ data, dataUpdatedAt: 5000, isSuccess: true, fetchStatus: 'idle' });
    rerender(<ResourceBar />);
    expect(getByText('100')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(getByText('102')).toBeTruthy();
  });

  it('freezes without dimming when the refetch is paused, and stays so while it is retried', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const base = {
      data: buildCityData({ rate: { food: 3600, wood: 0, stone: 0, iron: 0, gold: 0 } }),
      dataUpdatedAt: 0,
      isSuccess: true,
    };
    mockQueryResult({ ...base, fetchStatus: 'idle' });
    const { getByText, getByLabelText, rerender } = render(<ResourceBar />);
    const barStyle = () => flattenStyle(getByLabelText('resources.bar_accessibility').props['style']);
    const liveStyle = barStyle();
    expect(liveStyle).not.toHaveProperty('opacity');

    mockQueryResult({ ...base, fetchStatus: 'paused' });
    rerender(<ResourceBar />);

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(getByText('100')).toBeTruthy();
    expect(barStyle()).toEqual(liveStyle);

    mockQueryResult({ ...base, fetchStatus: 'fetching' });
    rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(getByText('100')).toBeTruthy();
    expect(barStyle()).toEqual(liveStyle);

    // The read succeeded: the bar is live again.
    mockQueryResult({ ...base, dataUpdatedAt: 10_000, fetchStatus: 'idle' });
    rerender(<ResourceBar />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(getByText('101')).toBeTruthy();
    expect(barStyle()).toEqual(liveStyle);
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

describe('ResourceBar on a tablet', () => {
  const SIGNAL = 'resources.storage_full_short';

  afterEach(() => {
    mockWindow = PHONE;
    act(() => onlineManager.setOnline(true));
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  function renderBar(window: typeof PHONE, amount = 1_200_000) {
    mockWindow = window;
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const current = { food: amount };
    mockQueryResult({ data: buildCityData({ current, capacity: current }), isSuccess: true });
    return render(<ResourceBar />);
  }

  function hostParent(node: ReactTestInstance): ReactTestInstance {
    let parent = node.parent;
    while (parent && typeof parent.type !== 'string') parent = parent.parent;
    if (!parent) throw new Error('no host parent');
    return parent;
  }

  it.each([
    ['820 wide', TABLET, 24, 16],
    // Two points short of the larger signal: the numeral keeps its size.
    ['810 wide', { ...TABLET, width: 810, height: 1080 }, 24, 14],
    ['768 wide', { ...TABLET, width: 768, height: 1024 }, 18, 14],
    ['744 wide', { ...TABLET, width: 744, height: 1133 }, 18, 14],
    ['on its side', { ...TABLET, width: 1180, height: 820 }, 24, 16],
  ])('keeps icon, numeral and signal on one line, %s', (_name, window, size, signalSize) => {
    const view = renderBar(window);

    expect(view.getByTestId('icon-barley')).toHaveStyle({ width: 24 });
    const amount = view.getByText('1.2M');
    expect(amount).toHaveStyle({ fontSize: size, fontWeight: '600', flexShrink: 0 });
    expect(view.getByText(SIGNAL)).toHaveStyle({ fontSize: signalSize });
    const text = hostParent(amount);
    // Compared outside of `expect`, which would print the whole tree on a failure.
    expect(text === hostParent(view.getByText(SIGNAL))).toBe(true);
    expect(hostParent(text) === hostParent(view.getByTestId('icon-barley'))).toBe(true);
    expect(hostParent(text)).toHaveStyle({ flexDirection: 'row' });
    expect(view.queryByTestId('icon-tray-alert')).toBeNull();
  });

  it('gives the numeral a line of its own, 600 wide', () => {
    const view = renderBar({ ...TABLET, width: 600, height: 960 }, 865_300);

    expect(view.getByTestId('icon-barley')).toHaveStyle({ width: 24 });
    const amount = view.getByText('865.3K');
    expect(amount).toHaveStyle({ fontSize: 18, fontWeight: '600' });
    const signal = view.getByText(SIGNAL);
    expect(signal).toHaveStyle({ fontSize: 14 });
    expect(hostParent(amount) === hostParent(signal)).toBe(false);
    expect(view.getByTestId('icon-tray-alert')).toBeTruthy();
  });

  it.each([600, 744, 768, 810, 820, 1180])('leaves room for the longest amount beside the signal, %d wide', (width) => {
    const view = renderBar({ ...TABLET, width }, 999_900);
    const amount = view.getByText('999.9K');
    const signal = view.getByText(SIGNAL);
    const size = (node: ReactTestInstance) =>
      StyleSheet.flatten(node.props['style']).fontSize as number;

    // The bar's padding and gaps, then the counter's share of the rest.
    const counter = (width - 2 * 8 - 4 * 4) / 5;
    // Measured in the system font: 3.65 ("999.9M") and 2.32 times the font size at the widest.
    const isInline = hostParent(amount) === hostParent(signal);
    const needed = isInline
      ? 24 + 4 + size(amount) * 3.65 + 4 + size(signal) * 2.32
      : Math.max(size(amount) * 3.65, 24 + 4 + 12 + 2 + size(signal) * 2.32);
    expect(needed).toBeLessThan(counter);
  });

  it('arranges every counter alike, whatever the length of its amount', () => {
    mockWindow = { ...TABLET, width: 744, height: 1133 };
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const full = { food: 1_200_000, wood: 865_300, stone: 512_400, iron: 128_000, gold: 7 };
    mockQueryResult({ data: buildCityData({ current: full, capacity: full }), isSuccess: true });
    const view = render(<ResourceBar />);

    for (const amount of ['1.2M', '865.3K', '512.4K', '128K', '7']) {
      expect(view.getByText(amount)).toHaveStyle({ fontSize: 18, flexShrink: 0 });
    }
  });

  it.each([
    [600, 24, 24],
    [744, 24, 0],
    [768, 24, 0],
    [820, 32, 0],
  ])('gives the skeleton the height of the counter, %d wide', (width, iconLine, numeralLine) => {
    const view = renderBar({ ...TABLET, width });
    expect(hostParent(view.getByTestId('icon-barley'))).toHaveStyle({ height: iconLine });
    if (numeralLine > 0) {
      expect(view.getByText('1.2M')).toHaveStyle({ lineHeight: numeralLine });
    }

    mockQueryResult({ isPending: true });
    const pill = render(<ResourceBar />).getAllByTestId('skeleton-pill')[0];
    // The reading, the gap and the meter.
    expect(pill).toHaveStyle({ height: iconLine + numeralLine + 4 + 4 });
  });

  it('goes back to two lines, never to a smaller numeral, when enlarged text does not fit', () => {
    const view = renderBar({ ...TABLET, fontScale: 2 });

    expect(view.getByText('1.2M')).toHaveStyle({ fontSize: 24 });
    expect(view.getByText(SIGNAL)).toHaveStyle({ fontSize: 14 });
    expect(view.getByTestId('icon-tray-alert')).toBeTruthy();
  });

  it.each([
    [320, 1],
    [360, 1],
    [412, 1],
    [360, 1.3],
  ])('keeps the signal whole and 8pt clear of the next icon, %d wide at %d times', (width, fontScale) => {
    const view = renderBar({ ...PHONE, width, fontScale });
    const signal = view.getByText(SIGNAL);
    const line = hostParent(signal);
    const room = StyleSheet.flatten(line.props['style']).paddingRight as number;

    // The bar's padding and gaps, then the counter's share of the rest.
    const counter = (width - 2 * 8 - 4 * 4) / 5;
    // Measured in the system font: 2.32 times the font size at the widest.
    const size = StyleSheet.flatten(signal.props['style']).fontSize as number;
    expect(16 + 4 + size * 2.32 * fontScale + room).toBeLessThanOrEqual(counter);
    expect(signal).toHaveStyle({ flexShrink: 1 });
    // What is left when enlarged text takes the whole line: this and the bar's gap.
    expect(room + 4).toBeGreaterThanOrEqual(8);
  });

  it('gives all five numerals 8pt of air at 320, without a lower bar', () => {
    const amounts = { food: 1960, wood: 12_990, stone: 999_950, iron: 1_999_999, gold: 1100 };
    const stylesAt = (width: number, fontScale = 1) => {
      mockWindow = { ...PHONE, width, fontScale };
      const rate = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
      const capacity = { food: 9e6, wood: 9e6, stone: 9e6, iron: 9e6, gold: 9e6 };
      mockQueryResult({ data: buildCityData({ current: amounts, capacity, rate }), isError: true });
      const view = render(<ResourceBar />);
      return ['1.9K', '12.9K', '999.9K', '1.9M', '1.1K'].map(
        (text) =>
          StyleSheet.flatten(view.getByText(text).props['style']) as Record<string, number>,
      );
    };

    const counter = (320 - 2 * 8 - 4 * 4) / 5;
    for (const style of stylesAt(320)) {
      expect(style).toMatchObject({ fontSize: 14, fontWeight: '600', lineHeight: 20 });
      // Whole, and with this margin and the bar's gap before the next one.
      expect(style['fontSize']! * 3.65).toBeLessThanOrEqual(counter - style['marginRight']!);
      expect(style['marginRight']! + 4).toBeGreaterThanOrEqual(8);
    }
    // Enlarged text is never drawn from the smaller size.
    for (const style of stylesAt(320, 1.3)) expect(style['fontSize']).toBe(16);
    for (const width of [360, 412]) {
      for (const style of stylesAt(width)) {
        expect(style['fontSize']).toBe(16);
        expect(style['marginRight']).toBeUndefined();
      }
    }
  });

  describe('at 320, by the amounts on show', () => {
    const NONE = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
    const SHORT = { food: 762, wood: 645, stone: 1000, iron: 1960, gold: 12_990 };
    const barAt = (
      current: typeof NONE,
      { rate = NONE, capacity = 9e6 }: { rate?: typeof NONE; capacity?: number } = {},
    ) => {
      mockWindow = { ...PHONE, width: 320, height: 693 };
      const full = { food: 9e6, wood: 9e6, stone: capacity, iron: 9e6, gold: 9e6 };
      mockQueryResult({
        data: buildCityData({ current, capacity: full, rate }),
        dataUpdatedAt: Date.now(),
        isError: true,
      });
      const view = render(<ResourceBar />);
      const styles = Object.values(current).map(
        (amount) =>
          StyleSheet.flatten(
            view.getAllByText(formatResourceAmount(amount))[0]!.props['style'],
          ) as Record<string, number>,
      );
      view.unmount();
      return styles;
    };
    const sizes = (...args: Parameters<typeof barAt>) => [
      ...new Set(barAt(...args).map((style) => style['fontSize'])),
    ];

    it('keeps the five numerals at their size while all of them have 8pt of air', () => {
      const counter = (320 - 2 * 8 - 4 * 4) / 5;
      expect(sizes(SHORT)).toEqual([16]);
      // "99.9M", the widest of these: a digit less than the longest, at 0.6 of the size or more.
      expect(16 * (3.65 - 0.6) + 4).toBeLessThanOrEqual(counter);
      expect(sizes({ ...SHORT, stone: 99_990_000 }, { capacity: 2e8 })).toEqual([16]);
    });

    it('takes all five one size down for a single long one, at the same height', () => {
      const long = { ...SHORT, stone: 999_950 };
      expect(sizes(long)).toEqual([14]);
      const heights = [...barAt(SHORT), ...barAt(long)].map((style) => style['lineHeight']);
      expect(new Set(heights).size).toBe(1);
    });

    it('does not resize as a rising amount passes a round one', () => {
      const rate = { ...NONE, stone: 100 };
      for (const stone of [199_950, 200_000, 200_100]) {
        expect(sizes({ ...SHORT, stone }, { rate })).toEqual([14]);
      }
      // One that stays there is measured as it is written.
      expect(sizes({ ...SHORT, stone: 200_000 })).toEqual([16]);
      expect(sizes({ ...SHORT, stone: 200_000 }, { rate, capacity: 200_000 })).toEqual([16]);
    });
  });

  it.each([
    ['a phone', PHONE],
    ['a phone on its side', { ...PHONE, width: 915, height: 412 }],
  ])('keeps the sizes of %s', (_name, window) => {
    const view = renderBar(window);

    expect(view.getByTestId('icon-barley')).toHaveStyle({ width: 16 });
    expect(view.getByText('1.2M')).toHaveStyle({ fontSize: 16 });
    expect(view.getByText(SIGNAL)).toHaveStyle({ fontSize: 12 });
    expect(view.queryByTestId('icon-tray-alert')).toBeNull();

    mockQueryResult({ isPending: true });
    expect(render(<ResourceBar />).getAllByTestId('skeleton-pill')[0]).toHaveStyle({ height: 44 });
  });
});
