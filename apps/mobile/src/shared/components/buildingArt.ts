import type { Artwork } from '@/shared/components/FittedArt';

/** Illustrations, not the player's own buildings: the first level, which promises the least. */
export const EMBASSY_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/city/illustrations/embassy.png'),
  width: 1152,
  height: 1152,
  drawing: { left: 90, top: 245, right: 1062, bottom: 1039 },
};

export const PALACE_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/city/illustrations/palace.png'),
  width: 1152,
  height: 1152,
  drawing: { left: 122, top: 232, right: 1030, bottom: 1013 },
};

export const BARRACKS_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/city/illustrations/barracks.png'),
  width: 768,
  height: 768,
  drawing: { left: 53, top: 214, right: 715, bottom: 698 },
};

export const ACADEMY_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/city/illustrations/academy.png'),
  width: 768,
  height: 768,
  drawing: { left: 54, top: 243, right: 715, bottom: 696 },
};

/** Where a new player's story starts: one realm for every world, whose terrain is the same. */
export const REALM_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/onboarding/realm.png'),
  width: 1152,
  height: 720,
  drawing: { left: 9, top: 7, right: 1143, bottom: 710 },
};
