import React from 'react';
import { Platform } from 'react-native';
import { render } from '@testing-library/react-native';
import { CATALOGUES } from '@castleroyale/localization';
import { MIN_TOUCH_TARGET, typography } from '@castleroyale/tooling/design-tokens';

import TabLayout from '../app/(tabs)/_layout';

type ScreenOptions = {
  tabBarStyle: { height: number };
  tabBarItemStyle: { paddingTop: number };
  tabBarLabelStyle: { fontSize: number; lineHeight: number };
};

let mockBottomInset = 0;
let mockFontScale = 1;
let mockScreenOptions: ScreenOptions | undefined;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 2, fontScale: mockFontScale }),
}));

jest.mock('expo-router', () => {
  const Tabs = (props: { screenOptions: ScreenOptions }) => {
    mockScreenOptions = props.screenOptions;
    return null;
  };
  Tabs.Screen = () => null;
  return { Tabs };
});

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('../src/features/economy/components/ResourceBar', () => ({ ResourceBar: () => null }));

/**
 * What expo-router's BottomTabItem spends around a label below the icon: the
 * bar's top border, 5 of padding on each side and a 28 tall icon.
 */
const NAVIGATOR_CHROME = 1 + 5 + 28 + 5;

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
  });

  it.each([0, 24, 34])('fits a whole label line above a %i bottom inset', (inset) => {
    const { tabBarStyle, tabBarItemStyle, tabBarLabelStyle } = options(inset);
    const item = tabBarStyle.height - inset - tabBarItemStyle.paddingTop;

    expect(tabBarLabelStyle.fontSize).toBe(typography.caption.size);
    expect(item - NAVIGATOR_CHROME).toBeGreaterThanOrEqual(tabBarLabelStyle.lineHeight);
    expect(item).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it('grows with the system font on Android', () => {
    Platform.OS = 'android';
    const { tabBarStyle, tabBarItemStyle, tabBarLabelStyle } = options(0, 2);

    expect(
      tabBarStyle.height - tabBarItemStyle.paddingTop - NAVIGATOR_CHROME,
    ).toBeGreaterThanOrEqual(tabBarLabelStyle.lineHeight * 2);
  });

  it('has a label for every tab in every locale', () => {
    for (const catalogue of Object.values(CATALOGUES)) {
      const { tabs } = (catalogue as { navigation: { tabs: Record<string, string> } }).navigation;
      expect(Object.keys(tabs).sort()).toEqual(['alliance', 'city', 'military', 'profile', 'world']);
      for (const label of Object.values(tabs)) expect(label.trim()).not.toBe('');
    }
  });
});
