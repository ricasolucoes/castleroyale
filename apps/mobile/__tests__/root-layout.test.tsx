import React from 'react';
import { AccessibilityInfo } from 'react-native';
import 'react-native-gesture-handler/jestSetup';
import { act, render, screen } from '@testing-library/react-native';

import RootLayout from '../app/_layout';

const mockStack = jest.fn();
const mockMounted = jest.fn();

// The real one paints nothing until the native side measures the screen.
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    Stack: (props: { screenOptions: { animation: string } }) => {
      mockStack(props.screenOptions.animation);
      useEffect(() => mockMounted(), []);
      return <View testID="stack" />;
    },
  };
});

const readSetting = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const listen = jest.mocked(AccessibilityInfo.addEventListener);
const animation = () => mockStack.mock.lastCall?.[0];

beforeEach(() => jest.clearAllMocks());

it.each([
  [true, 'fade'],
  [false, 'default'],
])('with reduced motion %s, changes screens with %s', async (isReduced, expected) => {
  readSetting.mockResolvedValueOnce(isReduced);
  render(<RootLayout />);

  // Painted without waiting for the system.
  expect(screen.getByTestId('stack')).toBeTruthy();
  expect(animation()).toBe('default');
  await act(async () => undefined);
  expect(animation()).toBe(expected);
  expect(mockMounted).toHaveBeenCalledTimes(1);
});

it('follows the setting without mounting the screens again', async () => {
  readSetting.mockResolvedValueOnce(false);
  render(<RootLayout />);
  await act(async () => undefined);
  const onChange = listen.mock.calls[0]![1] as unknown as (isEnabled: boolean) => void;

  act(() => onChange(true));
  expect(animation()).toBe('fade');
  expect(mockMounted).toHaveBeenCalledTimes(1);
});
