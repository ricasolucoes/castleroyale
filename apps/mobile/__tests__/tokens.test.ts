import {
  MIN_TOUCH_TARGET,
  palette,
  resourceColors,
  spacing,
} from '@castleroyale/tooling/design-tokens';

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

/**
 * Guards on the design system that are cheap to assert and expensive to
 * discover late. The full accessibility sweep lands in GSD Phase 41.
 */

describe('design tokens', () => {
  it('defines the same token shape in both themes', () => {
    expect(Object.keys(palette.light)).toEqual(Object.keys(palette.dark));
    expect(Object.keys(palette.light.text)).toEqual(Object.keys(palette.dark.text));
  });

  it('uses a 4pt spacing scale', () => {
    for (const value of Object.values(spacing)) {
      expect(value % 4).toBe(0);
    }
  });

  it('keeps the minimum touch target at 44pt', () => {
    // Below this, real thumbs miss. Changing it needs an accessibility review.
    expect(MIN_TOUCH_TARGET).toBe(44);
  });

  it('expresses every colour as a hex value', () => {
    const walk = (node: unknown): void => {
      if (typeof node === 'string') {
        expect(node).toMatch(/^#[0-9A-Fa-f]{6}$/);
        return;
      }
      if (typeof node === 'object' && node !== null) {
        Object.values(node).forEach(walk);
      }
    };
    walk(palette);
    walk(resourceColors);
  });
});

/** Each pair below is one the app draws; the lists follow the usages in `src`. */
describe.each(['light', 'dark'] as const)('contrast in the %s theme', (theme) => {
  const { accent, bg, border, hud, success, surface, text, warning } = palette[theme];

  it('keeps coloured text at 4.5:1 or better', () => {
    // Primary button label, active tab label, stale-map notice.
    expect(contrast(text.inverse, accent.bronze)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(accent.bronze, surface.raised)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(warning, hud.panel)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['accent.bronze', accent.bronze],
    ['accent.gold', accent.gold],
    ['success', success],
    ['warning', warning],
  ])('keeps %s icons and outlines at 3:1 or better', (_name, color) => {
    for (const background of [bg.base, surface.raised, surface.overlay, hud.panel]) {
      expect(contrast(color, background)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps progress fills and status badges at 3:1 or better', () => {
    expect(contrast(accent.bronze, border.subtle)).toBeGreaterThanOrEqual(3);
    expect(contrast(text.inverse, success)).toBeGreaterThanOrEqual(3);
  });
});
