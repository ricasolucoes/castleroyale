import technologies from '../../../packages/game-data/data/technologies.json';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { BUILDING_ICONS, UNMAPPED_BUILDING_ICON } from '../src/shared/components/buildingIcons';
import { RESOURCE_ICONS, STORAGE_FULL_ICON } from '../src/shared/components/resourceIcons';
import {
  TECHNOLOGY_CATEGORY_ICONS,
  TECHNOLOGY_ICONS,
  technologyIcon,
  UNMAPPED_TECHNOLOGY_ICON,
} from '../src/shared/components/technologyIcons';

describe('the glyph of a technology', () => {
  const own = Object.values(TECHNOLOGY_ICONS);

  it('exists for every technology in the game data, and for nothing else', () => {
    expect(Object.keys(TECHNOLOGY_ICONS).sort()).toEqual(technologies.map(({ code }) => code).sort());
  });

  it('is in the installed font', () => {
    const missing = [...own, ...Object.values(TECHNOLOGY_CATEGORY_ICONS)].filter(
      (name) => !(name in glyphs),
    );
    expect(missing).toEqual([]);
  });

  it('is its own, and means nothing else in the game', () => {
    const taken = new Set<string>([
      ...Object.values(TECHNOLOGY_CATEGORY_ICONS),
      ...Object.values(BUILDING_ICONS),
      ...Object.values(RESOURCE_ICONS),
      UNMAPPED_TECHNOLOGY_ICON,
      UNMAPPED_BUILDING_ICON,
      STORAGE_FULL_ICON,
    ]);
    expect(new Set(own).size).toBe(own.length);
    expect(own.filter((name) => taken.has(name))).toEqual([]);
  });

  it("falls back to its category's for a code this version does not know", () => {
    expect(technologyIcon({ code: 'masonry', category: 'construction' })).toBe('wall');
    expect(technologyIcon({ code: 'new', category: 'siege' })).toBe('target');
    expect(technologyIcon({ code: 'new', category: 'new' })).toBe(UNMAPPED_TECHNOLOGY_ICON);
  });
});
