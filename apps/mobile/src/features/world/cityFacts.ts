import type { WorldMapCity } from '@castleroyale/contracts';

import type { CastleMarker } from '@/features/world/rendering/castle';
import type { TranslateFn } from '@/i18n/useTranslation';

type Coordinate = { x: number; y: number };

/**
 * Chebyshev distance: the world grid is square and a march moves a tile at a
 * time, so "four tiles away" means four steps, not a diagonal in metres.
 */
export function tilesBetween(from: Coordinate, to: Coordinate): number {
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
}

/** Whose city it is, not its name: the server gives every city the same one. */
export function cityTitle(city: WorldMapCity, t: TranslateFn): string {
  if (city.is_player_city) return t('world.your_city');
  return city.player_name
    ? t('world.city_of', { player: city.player_name })
    : t('world.other_city');
}

/**
 * The alliance of the city's owner, or null when there is nothing to say: a server that
 * does not send the field has not said the owner has none.
 */
export function allianceFact(
  city: WorldMapCity,
  marker: CastleMarker | null,
  t: TranslateFn,
): string | null {
  if (city.alliance_tag) {
    return t(marker === 'ally' ? 'world.your_alliance' : 'world.city_alliance', {
      tag: city.alliance_tag,
    });
  }
  const isKnownToHaveNone =
    !city.is_player_city && Boolean(city.player_name) && city.alliance_tag === null;
  return isKnownToHaveNone ? t('world.city_no_alliance') : null;
}

/** How far a tile is from the player's city, or null on the city itself. */
export function distanceFact(distance: number | null, t: TranslateFn): string | null {
  if (distance === null || distance === 0) return null;
  return distance === 1
    ? t('world.distance_from_city_one')
    : t('world.distance_from_city', { tiles: distance });
}
