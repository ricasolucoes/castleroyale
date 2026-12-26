import technologies from '../../../packages/game-data/data/technologies.json';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { technologyArt } from '../src/features/technology/technologyArt';
import { BUILDING_ICONS, UNMAPPED_BUILDING_ICON } from '../src/shared/components/buildingIcons';
import { RESOURCE_ICONS, STORAGE_FULL_ICON } from '../src/shared/components/resourceIcons';
import {
  TECHNOLOGY_CATEGORY_ICONS,
  technologyCategoryIcon,
  UNMAPPED_TECHNOLOGY_ICON,
} from '../src/shared/components/technologyIcons';

describe('the picture of a technology', () => {
  it('exists for every technology in the game data', () => {
    expect(technologies.filter(({ code }) => technologyArt(code) === null)).toEqual([]);
  });

  it('is none for a code this version does not know', () => {
    expect(technologyArt('new')).toBeNull();
  });
});

describe('the glyph of a category', () => {
  const own = Object.values(TECHNOLOGY_CATEGORY_ICONS);

  it('exists for every category in the game data', () => {
    const categories = new Set(technologies.map(({ category }) => category));
    expect(Object.keys(TECHNOLOGY_CATEGORY_ICONS).sort()).toEqual([...categories].sort());
  });

  it('is in the installed font', () => {
    expect(own.filter((name) => !(name in glyphs))).toEqual([]);
  });

  it('is its own, and means nothing else in the game', () => {
    const taken = new Set<string>([
      ...Object.values(BUILDING_ICONS),
      ...Object.values(RESOURCE_ICONS),
      UNMAPPED_TECHNOLOGY_ICON,
      UNMAPPED_BUILDING_ICON,
      STORAGE_FULL_ICON,
    ]);
    expect(new Set(own).size).toBe(own.length);
    expect(own.filter((name) => taken.has(name))).toEqual([]);
  });

  it('falls back to one of its own for a category this version does not know', () => {
    expect(technologyCategoryIcon('siege')).toBe('wall-fire');
    expect(technologyCategoryIcon('new')).toBe(UNMAPPED_TECHNOLOGY_ICON);
  });
});
