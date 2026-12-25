import { Image, View } from 'react-native';

import sprites from '../../../../assets/map/map_sprites.json';
import { CASTLE_BLEED, type CastleMarker } from '@/features/world/rendering/castle';
import { CASTLE_DROP, spriteRect } from '@/features/world/rendering/scenery';

/* eslint-disable @typescript-eslint/no-require-imports */
const CASTLES = {
  player: { source: require('../../../../assets/map/map_castle_player.png'), sprite: sprites.castle_player },
  ally: { source: require('../../../../assets/map/map_castle_ally.png'), sprite: sprites.castle_ally },
  city: { source: require('../../../../assets/map/map_castle_other.png'), sprite: sprites.castle_other },
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Side of the picture over its box on a sheet: the castle fills the box, and its air passes it. */
const ON_SHEET = 1.25;

export type CastleFigureProps = {
  marker: CastleMarker;
  /** The tile the castle stands on. The figure itself is `CASTLE_BLEED` larger on every side. */
  tileSize: number;
  /** On the map it stands as large as there, past its box. On a sheet it fits the box. */
  ground?: 'map' | 'sheet';
};

/** The castle of the map, outside the map. No Skia: it is also drawn while Skia is on its way. */
export function CastleFigure({ marker, tileSize, ground = 'map' }: CastleFigureProps) {
  const { source, sprite } = CASTLES[marker];
  const bleed = tileSize * CASTLE_BLEED;
  const side = tileSize + bleed * 2;
  const onMap = spriteRect({ sprite: 'castle_player', x: 0.5, y: 0.5 + CASTLE_DROP }, sprite);
  const picture =
    ground === 'sheet'
      ? {
          left: (side * (1 - ON_SHEET)) / 2,
          top: (side * (1 - ON_SHEET)) / 2,
          width: side * ON_SHEET,
          height: side * ON_SHEET,
        }
      : {
          left: bleed + onMap.x * tileSize,
          top: bleed + onMap.y * tileSize,
          width: onMap.width * tileSize,
          height: onMap.height * tileSize,
        };

  return (
    <View aria-hidden pointerEvents="none" style={{ width: side, height: side }}>
      <Image source={source} resizeMode="contain" style={{ position: 'absolute', ...picture }} />
    </View>
  );
}
