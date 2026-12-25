import React, { type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { CATALOGUES } from '@castleroyale/localization';
import { MIN_TOUCH_TARGET, palette, typography, type ThemeName } from '@castleroyale/tooling/design-tokens';

import TabLayout from '../app/(tabs)/_layout';
import { holdBackground } from '../src/shared/utils/background';
import { useIsScreenInFront } from '../src/shared/utils/screenFocus';

type ScreenOptions = {
  tabBarStyle: { height: number; backgroundColor: string };
  tabBarActiveTintColor: string;
  tabBarInactiveTintColor: string;
  tabBarItemStyle: { paddingTop: number };
  tabBarLabelStyle: { fontSize: number; lineHeight: number };
};

let mockScheme: ThemeName = 'dark';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

let mockIsInFront = true;
let mockScreen: ReactNode = null;
let mockBottomInset = 0;
let mockFontScale = 1;
let mockSize = { width: 360, height: 800 };
let mockScreenOptions: ScreenOptions | undefined;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ ...mockSize, scale: 2, fontScale: mockFontScale }),
}));

jest.mock('expo-router', () => {
  const Tabs = (props: {
    screenOptions: ScreenOptions;
    tabBar: (props: object) => ReactNode;
    screenLayout: (props: { children: ReactNode }) => ReactNode;
  }) => {
    mockScreenOptions = props.screenOptions;
    return [props.screenLayout({ children: mockScreen }), props.tabBar({})];
  };
  Tabs.Screen = () => null;
  return { Tabs, useIsFocused: () => mockIsInFront };
});

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('expo-router/js-tabs', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { BottomTabBar: () => <View testID="tabs" /> };
});
jest.mock('../src/features/economy/components/ResourceBar', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { ResourceBar: () => <View testID="resources" /> };
});

/**
 * What expo-router's BottomTabItem spends around a label below the icon: the
 * bar's top border, 5 of padding on each side and a 28 tall icon.
 */
const NAVIGATOR_CHROME = 1 + 5 + 28 + 5;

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

function options(bottomInset: number, fontScale = 1): ScreenOptions {
  mockBottomInset = bottomInset;
  mockFontScale = fontScale;
  render(<TabLayout />);
  if (!mockScreenOptions) throw new Error('Tabs was not rendered');
  return mockScreenOptions;
}

describe('Tab bar', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOS;
    mockScheme = 'dark';
    mockSize = { width: 360, height: 800 };
  });

  it.each(['light', 'dark'] as const)('labels every tab at AA in the %s theme', (theme) => {
    mockScheme = theme;
    const { tabBarStyle, tabBarActiveTintColor, tabBarInactiveTintColor } = options(0);

    expect(tabBarStyle.backgroundColor).toBe(palette[theme].surface.raised);
    expect(tabBarActiveTintColor).not.toBe(tabBarInactiveTintColor);
    for (const tint of [tabBarActiveTintColor, tabBarInactiveTintColor]) {
      expect(contrast(tint, tabBarStyle.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each([0, 24, 34])('fits a whole label line above a %i bottom inset', (inset) => {
    const { tabBarStyle, tabBarItemStyle, tabBarLabelStyle } = options(inset);
    const item = tabBarStyle.height - inset - tabBarItemStyle.paddingTop;

    expect(tabBarLabelStyle.fontSize).toBe(typography.caption.size);
    expect(item - NAVIGATOR_CHROME).toBeGreaterThanOrEqual(tabBarLabelStyle.lineHeight);
    expect(item).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it.each([600, 820])('has larger labels, still whole, on a tablet %ipt wide', (width) => {
    mockSize = { width, height: 1180 };
    const { tabBarStyle, tabBarItemStyle, tabBarLabelStyle } = options(0);

    expect(tabBarLabelStyle.fontSize).toBe(typography.body.size);
    expect(
      tabBarStyle.height - tabBarItemStyle.paddingTop - NAVIGATOR_CHROME,
    ).toBeGreaterThanOrEqual(tabBarLabelStyle.lineHeight);
  });

  it('grows with the system font on Android', () => {
    Platform.OS = 'android';
    const { tabBarStyle, tabBarItemStyle, tabBarLabelStyle } = options(0, 2);

    expect(
      tabBarStyle.height - tabBarItemStyle.paddingTop - NAVIGATOR_CHROME,
    ).toBeGreaterThanOrEqual(tabBarLabelStyle.lineHeight * 2);
  });

  it('is out of reach behind a modal sheet, as the resources are', () => {
    options(0);
    const reachable = () => ['resources', 'tabs'].filter((id) => screen.queryByTestId(id));
    expect(reachable()).toEqual(['resources', 'tabs']);
    let release: () => void = () => undefined;
    act(() => {
      release = holdBackground();
    });
    expect(reachable()).toEqual([]);
    act(() => release());
    expect(reachable()).toEqual(['resources', 'tabs']);
  });

  it('keeps Tab out of a tab that is behind another, and tells its screen so', () => {
    const Screen = () => <View testID="screen">{String(useIsScreenInFront())}</View>;
    mockScreen = <Screen key="screen" />;
    for (const isInFront of [true, false]) {
      mockIsInFront = isInFront;
      options(0);
      const content = screen.getByTestId('screen');
      expect(content.props['children']).toBe(String(isInFront));
      const wrappers = screen.UNSAFE_getAllByType(View).filter(({ props }) => props['inert']);
      expect(wrappers).toHaveLength(isInFront ? 0 : 1);
      screen.unmount();
    }
    mockScreen = null;
    mockIsInFront = true;
  });

  it('has a label for every tab in every locale', () => {
    for (const catalogue of Object.values(CATALOGUES)) {
      const { tabs } = (catalogue as { navigation: { tabs: Record<string, string> } }).navigation;
      expect(Object.keys(tabs).sort()).toEqual(['alliance', 'city', 'military', 'profile', 'world']);
      for (const label of Object.values(tabs)) expect(label.trim()).not.toBe('');
    }
  });
});
