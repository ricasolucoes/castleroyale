import { palette, terrainColors } from '@castleroyale/tooling/design-tokens';

import { castleInk } from '../src/features/world/rendering/castle';
import { MARK_INK, mapInks } from '../src/features/world/rendering/ink';
import { ROAD_BED_OPACITY } from '../src/features/world/rendering/road';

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

const over = (top: Rgb, opacity: number, under: Rgb): Rgb =>
  top.map((c, i) => c * opacity + under[i]! * (1 - opacity)) as Rgb;

const TERRAINS = Object.keys(terrainColors) as (keyof typeof terrainColors)[];
const ROAD_BED = over(rgb(terrainColors.road.detail), ROAD_BED_OPACITY, rgb(terrainColors.road.base));

describe.each(['dark', 'light'] as const)('map inks in the %s theme', (name) => {
  const inks = mapInks({ name, color: palette[name] });
  const markRatio = (terrain: (typeof TERRAINS)[number]) => {
    // Wheel marks fall on the bed of the road, every other mark on the bare fill.
    const ground = terrain === 'road' ? ROAD_BED : rgb(terrainColors[terrain].base);
    const { ink, opacity } = MARK_INK[terrain];
    return contrast(over(rgb(inks[ink]), opacity, ground), ground);
  };

  it.each(TERRAINS.filter((terrain) => terrain !== 'plains'))(
    'draws the %s mark at about 3:1 over its own ground',
    (terrain) => {
      expect(markRatio(terrain)).toBeGreaterThanOrEqual(2.95);
      // Louder than this and terrain starts to compete with the cities.
      expect(markRatio(terrain)).toBeLessThan(3.6);
    },
  );

  // Plains has a band of its own. It covers most of the map, so its mark is the one
  // repeated everywhere: under 2.6:1 it recedes behind the rest, and over 2.35:1 the
  // tufts are still a shape, with no help from the green.
  it('keeps the plains mark visible, and quieter than every other', () => {
    const others = TERRAINS.filter((terrain) => terrain !== 'plains').map(markRatio);
    expect(markRatio('plains')).toBeGreaterThanOrEqual(2.35);
    expect(markRatio('plains')).toBeLessThan(2.6);
    expect(markRatio('plains')).toBeLessThan(Math.min(...others) - 0.4);
  });

  it('frames the selection in something apart from the gold castle and from terrain', () => {
    const [pale, dark, gold] = [inks.pale, inks.dark, castleInk('player', { color: palette[name] }).fill].map(
      rgb,
    ) as [Rgb, Rgb, Rgb];
    // The dark edge is what lies between the frame and the castle.
    expect(contrast(pale, dark)).toBeGreaterThan(4.5);
    expect(contrast(gold, dark)).toBeGreaterThan(4.5);
    // And the frame itself is lighter than the gold, not only another hue.
    expect(contrast(pale, gold)).toBeGreaterThan(1.6);
    for (const terrain of TERRAINS) {
      const base = rgb(terrainColors[terrain].base);
      expect(Math.max(contrast(pale, base), contrast(dark, base))).toBeGreaterThanOrEqual(3);
    }
  });
});

it.each(['dark', 'light'] as const)('keeps the castle in one piece on the %s sheet', (name) => {
  const { surface } = palette[name];
  for (const marker of ['player', 'ally', 'city'] as const) {
    const { fill, edge } = castleInk(marker, { color: palette[name] }, 'sheet');
    // The pole and the gaps are drawn in the edge alone, so it has to show on both.
    expect(contrast(rgb(edge), rgb(surface.raised))).toBeGreaterThan(1.6);
    expect(contrast(rgb(edge), rgb(fill))).toBeGreaterThan(4.5);
  }
});

// The city of the loading map stands on the bare ground, with the sheet's edge.
it.each(['dark', 'light'] as const)('keeps the loading castle and its grid visible on the %s ground', (name) => {
  const { bg, border, hud } = palette[name];
  const { fill, edge } = castleInk('player', { color: palette[name] }, 'sheet');
  expect(contrast(rgb(edge), rgb(bg.sunken))).toBeGreaterThan(1.9);
  expect(contrast(rgb(edge), rgb(fill))).toBeGreaterThan(4.5);
  const line = contrast(rgb(name === 'light' ? hud.edge : border.subtle), rgb(bg.sunken));
  expect(line).toBeGreaterThan(1.35);
  expect(line).toBeLessThan(1.6);
});

// The zoom button at its limit: off, but still a sign the player can make out.
it.each(['dark', 'light'] as const)('keeps the icon of a zoom button at its limit visible in the %s theme', (name) => {
  const { bg, text } = palette[name];
  expect(contrast(rgb(text.secondary), rgb(bg.sunken))).toBeGreaterThanOrEqual(3);
  expect(contrast(rgb(text.secondary), rgb(text.primary))).toBeGreaterThan(2);
});

it('sets the bed of the road apart from its shoulder', () => {
  expect(contrast(ROAD_BED, rgb(terrainColors.road.base))).toBeGreaterThan(1.3);
});

// Terrain does not follow the theme, so the map draws this pair on both.
describe('the gold of the map', () => {
  const ink = castleInk('player', { color: palette.light });
  const gold = rgb(ink.fill);
  const edge = rgb(ink.edge);

  it('is the same in both themes', () => {
    expect(castleInk('player', { color: palette.dark })).toEqual(ink);
  });

  it('keeps the towers and the gate of the player city apart', () => {
    expect(contrast(gold, edge)).toBeGreaterThan(4.5);
  });

  it.each(TERRAINS)('stands off %s by its fill or by its edge', (terrain) => {
    const base = rgb(terrainColors[terrain].base);
    expect(Math.max(contrast(gold, base), contrast(edge, base))).toBeGreaterThanOrEqual(3);
  });

  it.each(TERRAINS)('is brighter over %s than the light gold', (terrain) => {
    const base = rgb(terrainColors[terrain].base);
    expect(contrast(gold, base)).toBeGreaterThan(contrast(rgb(palette.light.accent.gold), base));
  });
});
