import { palette, terrainColors } from '@castleroyale/tooling/design-tokens';

import { MARK_INK, mapInks } from '../src/features/world/rendering/ink';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Rgb;

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: Rgb, second: Rgb): number {
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const TERRAINS = Object.keys(terrainColors) as (keyof typeof terrainColors)[];

describe.each(['dark', 'light'] as const)('map inks in the %s theme', (name) => {
  const inks = mapInks({ name, color: palette[name] });

  it.each(TERRAINS)('draws the %s mark at about 3:1 over its own fill', (terrain) => {
    const base = rgb(terrainColors[terrain].base);
    const { ink, opacity } = MARK_INK[terrain];
    const mark = rgb(inks[ink]).map((c, i) => c * opacity + base[i]! * (1 - opacity)) as Rgb;
    const ratio = contrast(mark, base);
    expect(ratio).toBeGreaterThanOrEqual(2.95);
    // Louder than this and terrain starts to compete with the cities.
    expect(ratio).toBeLessThan(3.6);
  });

  it('edges the selection frame in something it stands out from', () => {
    expect(contrast(rgb(palette[name].accent.gold), rgb(inks.dark))).toBeGreaterThan(4.5);
  });
});
