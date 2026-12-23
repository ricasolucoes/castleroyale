import type { TerrainKey } from '@castleroyale/tooling/design-tokens';

import type { AppTheme } from '@/theme';

/**
 * The two inks that draw over terrain. Terrain has the same colours in both
 * themes while the text tokens swap, so an ink is picked by what it is, not by
 * its role in the current theme.
 */
export function mapInks(theme: Pick<AppTheme, 'name' | 'color'>): { pale: string; dark: string } {
  const { primary, inverse } = theme.color.text;
  return theme.name === 'dark' ? { pale: primary, dark: inverse } : { pale: inverse, dark: primary };
}

/**
 * How each terrain's mark is inked over its own fill.
 *
 * `terrainColors.detail` sits between 1.5:1 and 1.9:1 against its base, which
 * leaves the hue to tell terrains apart. These opacities bring every mark to
 * about 3:1 and no further, so the castles stay the strongest thing on the map.
 * Road is the one dark mark: its base is the closest to that of hills.
 * `world-ink.test.ts` holds the ratio in both themes.
 */
export const MARK_INK: Record<TerrainKey, { ink: 'pale' | 'dark'; opacity: number }> = {
  plains: { ink: 'pale', opacity: 0.7 },
  forest: { ink: 'pale', opacity: 0.44 },
  hills: { ink: 'pale', opacity: 0.66 },
  mountains: { ink: 'pale', opacity: 0.54 },
  river: { ink: 'pale', opacity: 0.52 },
  road: { ink: 'dark', opacity: 0.8 },
};
