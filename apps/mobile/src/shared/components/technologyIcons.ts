import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

type GlyphName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * One glyph per category, for the section headings and the jump strip. Nothing in
 * them is newer than the game's castles. A technology has a picture of its own:
 * see `technologyArt.ts`.
 *
 * A new category must be added here, not left on the fallback: falling back
 * silently would reopen the colourblind-safety gap this map exists to close.
 * `technology-icons.test.ts` checks that each is in the installed glyph map.
 */
export const TECHNOLOGY_CATEGORY_ICONS: Record<string, GlyphName> = {
  economy: 'sack',
  military: 'sword-cross',
  defense: 'shield',
  logistics: 'wheel-barrow',
  construction: 'hammer',
  exploration: 'compass-outline',
  alliance: 'account-group-outline',
  siege: 'wall-fire',
};

/** A category with no mapping yet. Visually distinct from every entry above, on purpose. */
export const UNMAPPED_TECHNOLOGY_ICON: GlyphName = 'help-circle-outline';

export function technologyCategoryIcon(category: string): GlyphName {
  return TECHNOLOGY_CATEGORY_ICONS[category] ?? UNMAPPED_TECHNOLOGY_ICON;
}
