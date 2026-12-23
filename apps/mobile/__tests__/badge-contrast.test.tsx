import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { Badge, type BadgeProps } from '../src/shared/components/Badge';

let mockScheme: ThemeName = 'dark';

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

const VARIANTS: NonNullable<BadgeProps['variant']>[] = ['neutral', 'success', 'warning', 'danger'];

describe.each(['light', 'dark'] as const)('Badge in the %s theme', (theme) => {
  beforeEach(() => {
    mockScheme = theme;
  });

  it.each(VARIANTS)('renders %s text at 4.5:1 or better', (variant) => {
    const { getByText, toJSON } = render(<Badge label="3/3" variant={variant} />);
    const root = toJSON() as unknown as { props: { style: unknown } };
    const { backgroundColor } = StyleSheet.flatten(root.props.style as object) as {
      backgroundColor: string;
    };
    const { color } = StyleSheet.flatten(getByText('3/3').props['style']) as { color: string };

    // Proves the theme under test is the one rendered.
    expect(color).toBe(palette[theme].text.primary);
    expect(contrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives every variant its own outline', () => {
    const outlines = VARIANTS.map((variant) => {
      const root = render(<Badge label="x" variant={variant} />).toJSON() as unknown as {
        props: { style: unknown };
      };
      return (StyleSheet.flatten(root.props.style as object) as { borderColor: string }).borderColor;
    });
    expect(new Set(outlines).size).toBe(VARIANTS.length);
  });
});
