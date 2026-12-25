import { useMemo, useState } from 'react';
import { useImage, type SkImage } from '@shopify/react-native-skia';

/* eslint-disable @typescript-eslint/no-require-imports */
const GROUND = require('../../../../assets/map/map_ground.jpg');
const SPRITES = require('../../../../assets/map/map_sprites.png');
/* eslint-enable @typescript-eslint/no-require-imports */

export type MapArt =
  | { status: 'loading' }
  /** The map is then drawn with lines and flat colours, which need no picture. */
  | { status: 'failed' }
  | { status: 'ready'; ground: SkImage; sprites: SkImage };

/** The pictures of the map, which come with the app. */
export function useMapArt(): MapArt {
  const [hasFailed, setHasFailed] = useState(false);
  const ground = useImage(GROUND, () => setHasFailed(true));
  const sprites = useImage(SPRITES, () => setHasFailed(true));

  return useMemo(() => {
    if (ground && sprites) return { status: 'ready', ground, sprites };
    return { status: hasFailed ? 'failed' : 'loading' };
  }, [ground, sprites, hasFailed]);
}
