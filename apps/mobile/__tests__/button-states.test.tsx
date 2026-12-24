import React from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { Button, type ButtonProps, type ButtonVariant } from '../src/shared/components/Button';

let mockScheme: ThemeName = 'dark';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <View {...props} testID={`icon-${props.name}`} />
    ),
  };
});

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

/** WCAG 2.x relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'danger'];

function look(props: Omit<ButtonProps, 'title'>) {
  const view = render(<Button title="Go" testID="button" {...props} />);
  const box = view.getByTestId('button').children[0] as unknown as { props: { style: object } };
  const { backgroundColor, borderColor } = StyleSheet.flatten(box.props.style) as {
    backgroundColor: string;
    borderColor: string;
  };
  const { color } = StyleSheet.flatten(view.getByText('Go').props['style']) as { color: string };
  view.unmount();
  return { backgroundColor, borderColor, color };
}

describe.each(['light', 'dark'] as const)('Button in the %s theme', (theme) => {
  beforeEach(() => {
    mockScheme = theme;
  });

  it('renders the primary label at AA', () => {
    const { color, backgroundColor } = look({ variant: 'primary' });

    expect(backgroundColor).toBe(palette[theme].accent.bronze);
    expect(contrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(VARIANTS)('gives disabled %s its own surface and text, at AA', (variant) => {
    const active = look({ variant });
    const disabled = look({ variant, disabled: true });

    expect(disabled.backgroundColor).toBe(palette[theme].bg.sunken);
    expect(disabled.backgroundColor).not.toBe(active.backgroundColor);
    expect(disabled.color).not.toBe(active.color);
    expect(contrast(disabled.color, disabled.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(VARIANTS)('keeps the colours of %s while loading, at AA, unlike disabled', (variant) => {
    const loading = look({ variant, loading: true, disabled: true });

    expect(loading).toEqual(look({ variant }));
    expect(loading.backgroundColor).not.toBe(look({ variant, disabled: true }).backgroundColor);
    expect(contrast(loading.color, loading.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['the screen', 'bg.base'],
    ['a notice', 'hud.panel'],
    ['a sheet', 'surface.raised'],
  ])('outlines secondary at 3:1 or more against %s', (_name, token) => {
    const { borderColor, color, backgroundColor } = look({ variant: 'secondary' });
    const [group, name] = token.split('.') as ['bg', 'base'];

    expect(contrast(borderColor, palette[theme][group][name])).toBeGreaterThanOrEqual(3);
    expect(contrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('renders danger text at AA and keeps the danger outline', () => {
    const danger = look({ variant: 'danger' });

    expect(danger.borderColor).toBe(palette[theme].danger);
    expect(contrast(danger.color, danger.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Button accessibility', () => {
  it('is announced as an enabled button by default', () => {
    const { getByRole } = render(<Button title="Go" />);
    expect(getByRole('button', { name: 'Go', disabled: false })).toBeTruthy();
  });

  it('exposes disabled, keeps the caller state and ignores presses', () => {
    const onPress = jest.fn();
    const { getByRole } = render(
      <Button title="Go" disabled accessibilityState={{ busy: true }} onPress={onPress} />,
    );
    const button = getByRole('button', { name: 'Go', disabled: true, busy: true });

    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('Button while loading', () => {
  const reduceMotion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
  afterEach(() => reduceMotion.mockReset().mockResolvedValue(false));

  const show = async (isReduced: boolean, props: Partial<ButtonProps> = {}) => {
    reduceMotion.mockResolvedValue(isReduced);
    render(<Button title="Go" loading {...props} />);
    await act(async () => undefined);
  };
  const hourglass = () => screen.queryByTestId('icon-timer-sand', { includeHiddenElements: true });
  const boxStyle = () => {
    // The View inside the Box, which has the padding too.
    const box = screen.getByRole('button').children[0] as ReactTestInstance;
    const view = box.children[0] as ReactTestInstance;
    return StyleSheet.flatten(view.props['style']) as Record<string, number>;
  };

  it('is busy, keeps its name and ignores presses', async () => {
    const onPress = jest.fn();
    await show(false, { onPress });
    const button = screen.getByRole('button', { name: 'Go', disabled: true, busy: true });

    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('turns an indicator in the colour of the label', async () => {
    await show(false);
    const { color } = StyleSheet.flatten(screen.getByText('Go').props['style']) as { color: string };
    expect(screen.UNSAFE_getByType(ActivityIndicator).props['color']).toBe(color);
    expect(hourglass()).toBeNull();
  });

  it('shows a still mark under reduced motion', async () => {
    await show(true);
    expect(hourglass()).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  });

  it('takes the room of the mark from the padding, so the size stays', async () => {
    await show(false);
    const loading = boxStyle();
    const mark = StyleSheet.flatten(
      screen.UNSAFE_getByType(ActivityIndicator).parent?.props['style'],
    ) as { width: number; height: number };
    const label = StyleSheet.flatten(screen.getByText('Go').props['style']) as { lineHeight: number };
    screen.rerender(<Button title="Go" />);
    const normal = boxStyle();

    expect(2 * loading['paddingHorizontal']! + mark.width + loading['gap']!).toBe(
      2 * normal['paddingHorizontal']!,
    );
    expect(mark.height).toBeLessThanOrEqual(label.lineHeight);
    for (const key of ['paddingVertical', 'minHeight', 'borderWidth']) {
      expect(loading[key]).toBe(normal[key]);
    }
  });
});
