import type { ImageSourcePropType } from 'react-native';

/**
 * The picture of each technology in `packages/game-data/data/technologies.json`.
 *
 * Explicit because Metro only finds a `require` with a literal path. A code this
 * version does not know has none, and its card shows the glyph of its category.
 */
const TECHNOLOGY_ART: Record<string, ImageSourcePropType> = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  agriculture: require('../../../assets/technology/agriculture.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mining: require('../../../assets/technology/mining.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  weaponsmithing: require('../../../assets/technology/weaponsmithing.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  tactics: require('../../../assets/technology/tactics.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ironworking: require('../../../assets/technology/ironworking.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  fortress_doctrine: require('../../../assets/technology/fortress_doctrine.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  logistics_core: require('../../../assets/technology/logistics_core.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  supply_lines: require('../../../assets/technology/supply_lines.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  masonry: require('../../../assets/technology/masonry.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  engineering: require('../../../assets/technology/engineering.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  cartography: require('../../../assets/technology/cartography.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  pathfinding: require('../../../assets/technology/pathfinding.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  diplomatic_relations: require('../../../assets/technology/diplomatic_relations.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  trade_agreements: require('../../../assets/technology/trade_agreements.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  siege_engineering: require('../../../assets/technology/siege_engineering.png'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  fortification_breaking: require('../../../assets/technology/fortification_breaking.png'),
};

export function technologyArt(code: string): ImageSourcePropType | null {
  return TECHNOLOGY_ART[code] ?? null;
}
