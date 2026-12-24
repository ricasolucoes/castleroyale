import React from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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

describe('Intro artwork', () => {
  type Box = { left: number; top: number; width: number; height: number };
  const boxOf = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props['style'] as object) as unknown as Box;

  function openChapter(chapter: number) {
    render(<IntroCinematicScreen />);
    for (let step = 1; step < chapter; step += 1) fireEvent.press(screen.getByText('intro.next'));
  }
  const measure = (stage: { x: number; y: number; width: number; height: number }) =>
    fireEvent(screen.getByTestId('intro-stage'), 'layout', { nativeEvent: { layout: stage } });
  const artwork = (chapter: number) => screen.getByLabelText(`intro.chapter${chapter}_title`);

  // The drawn part of each file, without its transparent margin.
  const objects = [
    [3, { canvas: 1024, left: 98, top: 17, width: 868, height: 1496 }],
    [4, { canvas: 1254, left: 91, top: 37, width: 1122, height: 1175 }],
  ] as const;
  const stages = [
    { x: 0, y: 70, width: 360, height: 250 },
    { x: 0, y: 70, width: 412, height: 420 },
    { x: 0, y: 70, width: 820, height: 780 },
  ];

  it.each(objects.flatMap(([chapter, drawn]) => stages.map((stage) => [chapter, stage, drawn] as const)))(
    'shows the whole object of chapter %i, as large as fits, at the end of the zoom in %j',
    (chapter, stage, drawn) => {
      openChapter(chapter);
      measure(stage);

      const image = boxOf(artwork(chapter));
      const object = boxOf(artwork(chapter).parent!.parent!);
      const scale = image.width / drawn.canvas;
      // The box that zooms holds exactly the drawn part.
      expect(object.width).toBeCloseTo(drawn.width * scale);
      expect(object.height).toBeCloseTo(drawn.height * scale);
      expect(image.left).toBeCloseTo(-drawn.left * scale);
      expect(image.top).toBeCloseTo(-drawn.top * scale);

      const centre = [object.left + object.width / 2, object.top + object.height / 2] as const;
      expect(centre[0]).toBeCloseTo(stage.x + stage.width / 2);
      expect(centre[1]).toBeCloseTo(stage.y + stage.height / 2);

      const zoomed = [(object.width * 1.08) / stage.width, (object.height * 1.08) / stage.height];
      expect(Math.max(...zoomed)).toBeLessThanOrEqual(1);
      expect(Math.max(...zoomed)).toBeGreaterThan(0.93);
    },
  );

  it.each([1, 2])('keeps the scene of chapter %i covering the screen', (chapter) => {
    openChapter(chapter);
    measure(stages[0]!);

    expect(artwork(chapter).props['resizeMode']).toBe('cover');
    expect(boxOf(artwork(chapter))).toMatchObject({ width: '100%', height: '100%' });
  });

  it('steps through the chapters by touching either side of the art', () => {
    openChapter(3);
    measure(stages[0]!);
    const stage = within(screen.getByTestId('intro-stage'));

    fireEvent.press(stage.getByLabelText('intro.next'));
    expect(screen.getByText('intro.chapter4_title')).toBeTruthy();
    fireEvent.press(stage.getByLabelText('intro.previous'));
    expect(screen.getByText('intro.chapter3_title')).toBeTruthy();
  });

  it.each([
    [true, 0],
    [false, 1],
  ])('with reduced motion %s, zooms %i times', async (reduceMotion, zooms) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(reduceMotion);
    const timing = jest.spyOn(Animated, 'timing');
    try {
      openChapter(1);
      const zoomCall = timing.mock.calls.findIndex(([, config]) => config.toValue === 1.08);
      const start = jest.spyOn(timing.mock.results[zoomCall]!.value, 'start');
      await act(async () => {});
      expect(start).toHaveBeenCalledTimes(zooms);
    } finally {
      timing.mockRestore();
    }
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
