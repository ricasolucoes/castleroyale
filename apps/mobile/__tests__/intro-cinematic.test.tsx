import React from 'react';
import { AccessibilityInfo, Animated, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { MIN_TOUCH_TARGET, palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { IntroCinematicScreen } from '../src/features/narrative/components/IntroCinematicScreen';

let mockScheme: ThemeName = 'dark';

// The touch areas are hidden from assistive technology.
const HIDDEN = { includeHiddenElements: true };
const readSetting = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
// Unanswered, unless a test is about the answer.
beforeEach(() => readSetting.mockReturnValue(new Promise(() => undefined)));
afterAll(() => readSetting.mockReset().mockResolvedValue(false));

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
  function openChapter(chapter: number) {
    render(<IntroCinematicScreen />);
    for (let step = 1; step < chapter; step += 1) fireEvent.press(screen.getByText('intro.next'));
  }
  const styleOf = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props['style'] as object) as Record<string, unknown>;
  const measure = (height: number) =>
    fireEvent(screen.getByTestId('intro-stage'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 70, width: 360, height } },
    });
  const artwork = (chapter: number) => screen.getByLabelText(`intro.chapter${chapter}_title`);
  const scene = (chapter: number) => screen.getByTestId(`intro-scene-${chapter}`, HIDDEN);

  it.each([1, 2, 3, 4])(
    'covers with chapter %i the space the header and the text leave, and no more',
    (chapter) => {
      openChapter(chapter);

      expect(artwork(chapter).props['resizeMode']).toBe('cover');
      expect(styleOf(artwork(chapter))).toMatchObject({ width: '100%', height: '100%' });
      // Follows the stage by layout alone, whatever the height of the text.
      expect(styleOf(scene(chapter))).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
      const stage = screen.getByTestId('intro-stage');
      expect(within(stage).getByLabelText(`intro.chapter${chapter}_title`)).toBeTruthy();
      expect(styleOf(stage)).toMatchObject({ flex: 1, overflow: 'hidden' });
    },
  );

  it('gives each chapter its own scene', () => {
    const sources = [1, 2, 3, 4].map((chapter) => {
      openChapter(chapter);
      const { source } = artwork(chapter).props as { source: unknown };
      screen.unmount();
      return JSON.stringify(source);
    });
    expect(new Set(sources).size).toBe(4);
  });

  it('keeps the last scene still over the new one, out of the screen reader', () => {
    openChapter(1);
    measure(350);
    fireEvent.press(screen.getByText('intro.next'));
    measure(300);

    expect(styleOf(scene(1))).toMatchObject({ height: 350, bottom: 'auto' });
    expect(screen.queryByLabelText('intro.chapter1_title')).toBeNull();
    expect(styleOf(scene(2))['height']).toBeUndefined();

    fireEvent.press(screen.getByText('intro.next'));
    expect(screen.queryByTestId('intro-scene-1', HIDDEN)).toBeNull();
    expect(styleOf(scene(2))['height']).toBe(300);
  });

  it('fades the first scene in only once it is loaded, so none shows empty', () => {
    openChapter(1);
    expect(styleOf(scene(1))['opacity']).toBe(0);

    const timing = jest.spyOn(Animated, 'timing');
    fireEvent(artwork(1), 'loadEnd');
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]![1]).toMatchObject({ toValue: 1 });
    timing.mockRestore();
  });

  it('puts the next scene whole under the last one, which leaves once the next is loaded', () => {
    openChapter(1);
    fireEvent(artwork(1), 'loadEnd');
    const timing = jest.spyOn(Animated, 'timing');
    fireEvent.press(screen.getByText('intro.next'));

    const order = screen.getAllByTestId(/^intro-scene-/, HIDDEN).map((node) => node.props['testID']);
    expect([...new Set(order)]).toEqual(['intro-scene-2', 'intro-scene-1']);
    // Nothing of the screen behind shows where the new scene is taller.
    expect(styleOf(scene(2))['opacity']).toBe(1);
    expect(timing.mock.calls.filter(([, config]) => config.toValue === 0)).toHaveLength(0);

    fireEvent(artwork(2), 'loadEnd');
    expect(timing.mock.calls.filter(([, config]) => config.toValue === 0)).toHaveLength(1);
    timing.mockRestore();
  });

  it('steps through the chapters by touching either side of the art', () => {
    openChapter(3);

    fireEvent.press(screen.getByTestId('intro-tap-next', HIDDEN));
    expect(screen.getByText('intro.chapter4_title')).toBeTruthy();
    fireEvent.press(screen.getByTestId('intro-tap-previous', HIDDEN));
    expect(screen.getByText('intro.chapter3_title')).toBeTruthy();
  });

  describe('zoom', () => {
    const listen = jest.mocked(AccessibilityInfo.addEventListener);
    let timing: jest.SpyInstance;
    beforeEach(() => {
      timing = jest.spyOn(Animated, 'timing');
      listen.mockClear();
    });
    afterEach(() => timing.mockRestore());
    const zooms = () =>
      timing.mock.calls.filter(([, config]) => (config as { toValue: number }).toValue === 1.08);

    it.each([
      [true, 0],
      [false, 1],
    ])('with reduced motion %s, runs %i times', async (reduceMotion, times) => {
      readSetting.mockResolvedValue(reduceMotion);
      openChapter(1);
      expect(zooms()).toHaveLength(0);
      await act(async () => {});
      expect(zooms()).toHaveLength(times);
    });

    it('stops when the setting is turned on with the intro open', async () => {
      readSetting.mockResolvedValue(false);
      openChapter(1);
      await act(async () => {});
      const call = timing.mock.calls.findIndex(([, config]) => config.toValue === 1.08);
      const stop = jest.spyOn(timing.mock.results[call]!.value, 'stop');
      const onChange = listen.mock.calls[0]![1] as unknown as (isEnabled: boolean) => void;

      act(() => onChange(true));
      expect(stop).toHaveBeenCalledTimes(1);
      expect(zooms()).toHaveLength(1);
    });
  });
});

describe('Intro in large text', () => {
  const styleOf = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id, HIDDEN).props['style']) as Record<string, unknown>;

  it.each([1, 2, 3, 4])('scrolls the texts of chapter %i and leaves the buttons out of it', (chapter) => {
    render(<IntroCinematicScreen />);
    for (let step = 1; step < chapter; step += 1) fireEvent.press(screen.getByText('intro.next'));
    const text = within(screen.UNSAFE_getByType(ScrollView));

    for (const part of ['subtitle', 'title', 'body']) {
      expect(text.getByText(`intro.chapter${chapter}_${part}`)).toBeTruthy();
    }
    expect(text.queryAllByRole('button')).toHaveLength(0);
    expect(within(screen.getByTestId('intro-actions')).getAllByRole('button')).toHaveLength(
      chapter === 1 ? 1 : 2,
    );
  });

  it('gives up the height of the text, never that of the buttons', () => {
    render(<IntroCinematicScreen />);

    expect(styleOf('intro-panel')['flexShrink']).toBe(1);
    expect(styleOf('intro-text')).toMatchObject({ flexGrow: 0 });
    expect(styleOf('intro-actions')['flexShrink']).toBeUndefined();
    expect(styleOf('intro-actions')['flexWrap']).toBe('wrap');
    // Some of the art stays too.
    expect(styleOf('intro-stage')['minHeight']).toBe(48);
  });

  it('draws a line over the buttons only while there is text left below', () => {
    render(<IntroCinematicScreen />);
    const line = () => styleOf('intro-actions')['borderTopColor'];
    const text = screen.UNSAFE_getByType(ScrollView);
    const layout = (height: number) =>
      fireEvent(text, 'layout', { nativeEvent: { layout: { height } } });
    const scrollTo = (y: number) =>
      fireEvent.scroll(text, { nativeEvent: { contentOffset: { x: 0, y } } });

    layout(300);
    fireEvent(text, 'contentSizeChange', 320, 300);
    expect(line()).toBe(palette.dark.bg.base);

    fireEvent(text, 'contentSizeChange', 320, 500);
    expect(line()).toBe(palette.dark.text.secondary);
    scrollTo(100);
    expect(line()).toBe(palette.dark.text.secondary);
    scrollTo(200);
    expect(line()).toBe(palette.dark.bg.base);
  });
});

describe('Intro for screen readers', () => {
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  beforeEach(() => {
    jest.useFakeTimers();
    focus.mockClear();
  });
  afterEach(() => {
    screen.unmount();
    jest.useRealTimers();
  });
  const settle = () => act(() => jest.advanceTimersByTime(400));

  it('hides the touch areas, which repeat the buttons', () => {
    render(<IntroCinematicScreen />);

    for (const id of ['intro-tap-previous', 'intro-tap-next']) {
      expect(screen.queryByTestId(id)).toBeNull();
      expect(screen.getByTestId(id, HIDDEN).props['accessibilityLabel']).toBeUndefined();
    }
    expect(screen.getAllByRole('button', { name: 'intro.next' })).toHaveLength(1);
  });

  it('names the progress bar', () => {
    render(<IntroCinematicScreen />);
    expect(
      screen.getByRole('progressbar', { name: 'intro.chapter_count:{"current":1,"total":4}' }),
    ).toBeTruthy();
  });

  it('leaves the focus alone on opening, and moves it to the title once a new chapter shows', () => {
    render(<IntroCinematicScreen />);
    settle();
    expect(focus).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('intro.next'));
    expect(focus).not.toHaveBeenCalled();
    settle();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenLastCalledWith(expect.anything(), 'focus');
    expect(screen.getByRole('header', { name: 'intro.chapter2_title' })).toBeTruthy();

    fireEvent.press(screen.getByText('intro.previous'));
    settle();
    expect(focus).toHaveBeenCalledTimes(2);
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
