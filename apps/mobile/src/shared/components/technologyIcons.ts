import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

type GlyphName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * One glyph per category, for the section headings and the jump strip.
 *
 * A new category must be added here, not left on the fallback: falling back
 * silently would reopen the colourblind-safety gap this map exists to close.
 */
export const TECHNOLOGY_CATEGORY_ICONS: Record<string, GlyphName> = {
  economy: 'sack',
  military: 'sword-cross',
  defense: 'shield',
  logistics: 'truck-fast',
  construction: 'hammer-wrench',
  exploration: 'compass-outline',
  alliance: 'account-group-outline',
  siege: 'target',
};

/**
 * One glyph per technology in `packages/game-data/data/technologies.json`, for its
 * card. None repeats a category, a building, a resource or another glyph the app
 * already gives a meaning to: iron is `anvil`, so ironworking is what a smith makes.
 *
 * Every name in both maps is in the installed MaterialCommunityIcons glyph map;
 * `technology-icons.test.ts` checks it, and that no code is missing or repeated.
 */
export const TECHNOLOGY_ICONS: Record<string, GlyphName> = {
  agriculture: 'sprout',
  mining: 'pickaxe',
  weaponsmithing: 'axe-battle',
  tactics: 'strategy',
  ironworking: 'horseshoe',
  fortress_doctrine: 'chess-rook',
  logistics_core: 'package-variant-closed',
  supply_lines: 'map-marker-path',
  masonry: 'wall',
  engineering: 'ruler-square-compass',
  cartography: 'map-search',
  pathfinding: 'sign-direction',
  diplomatic_relations: 'script-text-outline',
  trade_agreements: 'scale-balance',
  siege_engineering: 'cogs',
  fortification_breaking: 'bomb',
};

/** A category with no mapping yet. Visually distinct from every entry above, on purpose. */
export const UNMAPPED_TECHNOLOGY_ICON: GlyphName = 'help-circle-outline';

export function technologyCategoryIcon(category: string): GlyphName {
  return TECHNOLOGY_CATEGORY_ICONS[category] ?? UNMAPPED_TECHNOLOGY_ICON;
}

/** A technology this version does not know yet shows its category's glyph. */
export function technologyIcon({ code, category }: { code: string; category: string }): GlyphName {
  return TECHNOLOGY_ICONS[code] ?? technologyCategoryIcon(category);
}
