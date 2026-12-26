import React from 'react';
import { AccessibilityInfo, ActivityIndicator, Dimensions, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { palette } from '@castleroyale/tooling/design-tokens';

import { MapLoading } from '../src/features/world/components/MapLoading';
import { Button } from '../src/shared/components/Button';
import { LoadingMark } from '../src/shared/components/LoadingMark';
import { SceneMessage } from '../src/shared/components/SceneMessage';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));
jest.mock('../src/features/world/components/CastleFigure', () => ({ CastleFigure: () => null }));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <View {...props} testID={`icon-${props.name}`} />
    ),
  };
});

const readSetting = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const hourglass = () => screen.queryByTestId('icon-timer-sand', { includeHiddenElements: true });
const spinners = () => screen.UNSAFE_queryAllByType(ActivityIndicator);
const { bronze } = palette.dark.accent;

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const showOn = (width: number, height: number) => {
  const size = { width, height, scale: 1, fontScale: 1 };
  Dimensions.set({ window: size, screen: size });
};
beforeEach(() => showOn(360, 800));
afterAll(() => Dimensions.set(initial));

describe.each([
  ['Button', <Button key="button" title="Go" loading />, palette.dark.text.inverse],
  ['SceneMessage', <SceneMessage key="scene" tone="working" title="Carregando" />, bronze],
  [
    'MapLoading',
    <MapLoading
      key="map"
      bounds={{ minX: 0, maxX: 16, minY: 0, maxY: 16 }}
      playerX={8}
      playerY={8}
      showsCity
    />,
    bronze,
  ],
])('the wait in %s', (_name, waiting, color) => {
  afterEach(() => readSetting.mockReset().mockResolvedValue(false));
  const show = async (isReduced: boolean) => {
    readSetting.mockResolvedValue(isReduced);
    render(waiting);
    await act(async () => undefined);
  };

  it('turns, small and in its colour', async () => {
    await show(false);
    expect(spinners()).toHaveLength(1);
    expect(spinners()[0]!.props).toMatchObject({ size: 'small', color });
    expect(hourglass()).toBeNull();
  });

  it('is a still hourglass of the same size under reduced motion', async () => {
    await show(true);
    expect(spinners()).toHaveLength(0);
    expect(hourglass()?.props).toMatchObject({ size: 20, color });
  });
});

it.each([
  [false, 'large'],
  [true, null],
])('is as tall as the icon of a failure on a tablet, reduced motion %s', async (isReduced, spinner) => {
  showOn(820, 1180);
  readSetting.mockResolvedValue(isReduced);
  render(<SceneMessage tone="working" title="Carregando" />);
  await act(async () => undefined);

  expect(spinners().map((mark) => mark.props['size'] as unknown)).toEqual(spinner ? [spinner] : []);
  if (isReduced) expect(hourglass()?.props['size']).toBe(48);
  expect(screen.UNSAFE_getByType(LoadingMark).props['size']).toBe(48);
  readSetting.mockReset().mockResolvedValue(false);
});

it('holds its place, empty, until the system answers', async () => {
  render(<LoadingMark color={bronze} />);
  const { width, height } = StyleSheet.flatten(
    screen.root.props['style'] as object,
  ) as { width: number; height: number };

  expect([width, height]).toEqual([20, 20]);
  expect(spinners()).toHaveLength(0);
  expect(hourglass()).toBeNull();
  await act(async () => undefined);
});
