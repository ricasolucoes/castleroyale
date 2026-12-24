import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, within } from '@testing-library/react-native';
import { MIN_TOUCH_TARGET, palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { IntroCinematicScreen } from '../src/features/narrative/components/IntroCinematicScreen';

let mockScheme: ThemeName = 'dark';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

jest.mock('expo-router', () => ({
  router: {
    canGoBack: jest.fn(() => false),
    back: jest.fn(),
    replace: jest.fn(),
  },
}));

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

describe('IntroCinematicScreen', () => {
  it('renders initial chapter with narrative title, body, and next button', () => {
    const { getByText } = render(<IntroCinematicScreen />);

    expect(getByText('intro.chapter1_title')).toBeTruthy();
    expect(getByText('intro.chapter1_body')).toBeTruthy();
    expect(getByText('intro.next')).toBeTruthy();
  });

  it('steps forward through chapters and reaches the final start journey CTA', () => {
    const { getByText, queryByText } = render(<IntroCinematicScreen />);

    // Chapter 1 -> Chapter 2
    fireEvent.press(getByText('intro.next'));
    expect(getByText('intro.chapter2_title')).toBeTruthy();
    expect(getByText('intro.previous')).toBeTruthy();

    // Chapter 2 -> Chapter 3
    fireEvent.press(getByText('intro.next'));
    expect(getByText('intro.chapter3_title')).toBeTruthy();

    // Chapter 3 -> Chapter 4 (Final)
    fireEvent.press(getByText('intro.next'));
    expect(getByText('intro.chapter4_title')).toBeTruthy();
    expect(getByText('intro.start_journey')).toBeTruthy();
    expect(queryByText('intro.next')).toBeNull();
  });

  it('can step backwards with the previous button', () => {
    const { getByText } = render(<IntroCinematicScreen />);

    fireEvent.press(getByText('intro.next'));
    expect(getByText('intro.chapter2_title')).toBeTruthy();

    fireEvent.press(getByText('intro.previous'));
    expect(getByText('intro.chapter1_title')).toBeTruthy();
  });

  it('calls onComplete when skip button is pressed', () => {
    const onComplete = jest.fn();
    const { getByLabelText } = render(<IntroCinematicScreen onComplete={onComplete} />);

    fireEvent.press(getByLabelText('intro.skip'));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe.each(['light', 'dark'] as const)('Intro legibility in the %s theme', (theme) => {
  beforeEach(() => {
    mockScheme = theme;
  });

  const styleOf = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props['style'] as object) as Record<string, unknown>;

  it.each([1, 2, 3, 4])(
    'keeps every text of chapter %i at AA on its own opaque plate',
    (chapter) => {
      const { getByText, getByTestId } = render(<IntroCinematicScreen />);
      for (let step = 1; step < chapter; step += 1) fireEvent.press(getByText('intro.next'));

      const plates = {
        'intro-header': [/^intro\.chapter_count/, /^intro\.skip/],
        'intro-panel': [
          `intro.chapter${chapter}_title`,
          `intro.chapter${chapter}_subtitle`,
          `intro.chapter${chapter}_body`,
        ],
      };
      for (const [plate, texts] of Object.entries(plates)) {
        const { backgroundColor, opacity } = styleOf(getByTestId(plate));
        expect(backgroundColor).toBe(palette.dark.bg.base);
        expect(opacity).toBeUndefined();
        for (const text of texts) {
          const node = within(getByTestId(plate)).getByText(text);
          expect(
            contrast(styleOf(node)['color'] as string, palette.dark.bg.base),
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it('tells read, current and coming chapters apart by shape', () => {
    const { getByText, getByTestId, getByRole } = render(<IntroCinematicScreen />);
    fireEvent.press(getByText('intro.next'));
    const [read, current, coming] = [1, 2, 3].map((id) =>
      styleOf(getByTestId(`intro-segment-${id}`)),
    ) as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];

    expect(current['height']).toBeGreaterThan(read['height'] as number);
    expect(coming['height']).toBe(read['height']);
    expect(read['backgroundColor']).toBeDefined();
    expect(coming['backgroundColor']).toBeUndefined();
    for (const { borderColor } of [read, current, coming]) {
      expect(contrast(borderColor as string, palette.dark.bg.base)).toBeGreaterThanOrEqual(3);
    }
    expect(getByRole('progressbar').props['accessibilityValue']).toMatchObject({ now: 2, max: 4 });
  });

  it('gives the skip button a full touch target', () => {
    const { getByLabelText } = render(<IntroCinematicScreen />);
    const { minWidth, minHeight } = styleOf(getByLabelText('intro.skip'));

    expect(minWidth).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });
});
