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

/** Where a new player's story starts: one realm for every world, whose terrain is the same. */
export const REALM_ART: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../assets/onboarding/realm.png'),
  width: 1152,
  height: 720,
  drawing: { left: 9, top: 11, right: 1143, bottom: 710 },
};
