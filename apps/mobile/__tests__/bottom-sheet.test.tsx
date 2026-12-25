import React, { type FC } from 'react';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import type { BottomSheetHandleProps } from '@gorhom/bottom-sheet';

import { palette } from '@castleroyale/tooling/design-tokens';

import { BottomSheet } from '../src/shared/components/BottomSheet';

// The container is a stand-in that draws the parts as gorhom does; the handle is the real one.
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const { default: BottomSheetHandle } = jest.requireActual(
    '@gorhom/bottom-sheet/lib/commonjs/components/bottomSheetHandle/BottomSheetHandle',
  );
  return {
    __esModule: true,
    default: ({
      backgroundComponent: Background,
      backgroundStyle,
      handleComponent: Handle,
      handleIndicatorStyle,
      children,
      ...rest
    }: {
      backgroundComponent: React.ElementType;
      backgroundStyle: object;
      handleComponent: React.ElementType | null;
      handleIndicatorStyle: object;
      children: React.ReactNode;
    }) => (
      <View testID="sheet" {...rest}>
        <View testID="background">
          <Background pointerEvents="none" style={backgroundStyle} />
        </View>
        {children}
        <View testID="handle">{Handle && <Handle indicatorStyle={handleIndicatorStyle} />}</View>
      </View>
    ),
    BottomSheetHandle,
    BottomSheetScrollView: View,
  };
});

/** What a screen reader would be told by any view of a part. */
function spoken(part: ReactTestInstance) {
  return part
    .findAllByType(View)
    .map(({ props }) => props as Record<string, unknown>)
    .filter(
      (props) =>
        props['accessible'] ||
        props['accessibilityRole'] ||
        props['accessibilityLabel'] ||
        props['accessibilityHint'],
    );
}

it('is not an element of its own, so what is in it can be reached', () => {
  render(<BottomSheet />);

  // `undefined` would bring back the defaults of the library.
  expect(screen.getByTestId('sheet').props).toMatchObject({
    accessible: false,
    accessibilityRole: null,
    accessibilityLabel: null,
  });
});

it('says nothing for the background, which keeps its look', () => {
  render(<BottomSheet backgroundStyle={{ opacity: 0.5 }} />);
  const background = screen.getByTestId('background');

  expect(spoken(background)).toEqual([]);
  const drawn = background.findAllByType(View).at(-1)!.props as Record<string, object>;
  expect(drawn['pointerEvents']).toBe('none');
  expect(StyleSheet.flatten(drawn['style'])).toEqual({
    backgroundColor: expect.any(String),
    borderRadius: 15,
    opacity: 0.5,
  });
});

it('draws the handle in the colour that reads on the sheet', () => {
  render(<BottomSheet />);
  const colors = screen
    .getByTestId('handle')
    .findAllByType(View)
    .map(({ props }) => StyleSheet.flatten(props['style'] as object) as { backgroundColor?: string })
    .flatMap(({ backgroundColor }) => backgroundColor ?? []);
  expect([palette.light, palette.dark].map(({ text }) => text.secondary)).toContain(colors.at(-1));
});

it('says nothing for the handle, not even in a handle of the sheet itself', () => {
  const { BottomSheetHandle } = jest.requireMock<{ BottomSheetHandle: FC<BottomSheetHandleProps> }>(
    '@gorhom/bottom-sheet',
  );
  const OwnHandle = (props: BottomSheetHandleProps) => (
    <View testID="own">
      <BottomSheetHandle {...props} />
    </View>
  );

  render(<BottomSheet />);
  expect(screen.getByTestId('handle').findAllByType(View).length).toBeGreaterThan(1);
  expect(spoken(screen.getByTestId('handle'))).toEqual([]);

  screen.rerender(<BottomSheet handleComponent={OwnHandle} />);
  expect(screen.getByTestId('own').findAllByType(View).length).toBeGreaterThan(1);
  expect(spoken(screen.getByTestId('handle'))).toEqual([]);

  screen.rerender(<BottomSheet handleComponent={null} />);
  expect(screen.getByTestId('handle').children).toEqual([]);
});
