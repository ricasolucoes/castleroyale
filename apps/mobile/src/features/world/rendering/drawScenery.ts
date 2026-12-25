import {
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia';

import sprites from '../../../../assets/map/map_sprites.json';
import { spriteRect, type Placement, type Sprite, type SpriteName } from './scenery';

const SPRITES: Record<SpriteName, Sprite> = sprites;

/** Tiles across one repeat of `map_ground.jpg`. */
const GROUND_TILES = 4;

/** The field under everything, from edge to edge. It stays put when more map is loaded. */
export function drawField(
  canvas: SkCanvas,
  ground: SkImage,
  map: { width: number; height: number; minX: number; minY: number },
  tileSize: number,
): void {
  const matrix = Skia.Matrix();
  matrix.translate(-(map.minX % GROUND_TILES) * tileSize, -(map.minY % GROUND_TILES) * tileSize);
  const scale = (tileSize * GROUND_TILES) / ground.width();
  matrix.scale(scale, scale);
  const paint = Skia.Paint();
  paint.setShader(
    ground.makeShaderOptions(
      TileMode.Repeat,
      TileMode.Repeat,
      FilterMode.Linear,
      MipmapMode.Linear,
      matrix,
    ),
  );
  canvas.drawRect(Skia.XYWHRect(0, 0, map.width, map.height), paint);
}

export function drawPlacements(
  canvas: SkCanvas,
  atlas: SkImage,
  placements: readonly Placement[],
  tileSize: number,
): void {
  const paint = Skia.Paint();
  for (const placement of placements) {
    const sprite = SPRITES[placement.sprite];
    const { x, y, width, height } = spriteRect(placement, sprite);
    canvas.drawImageRectOptions(
      atlas,
      Skia.XYWHRect(sprite.x, sprite.y, sprite.width, sprite.height),
      Skia.XYWHRect(x * tileSize, y * tileSize, width * tileSize, height * tileSize),
      FilterMode.Linear,
      MipmapMode.Linear,
      paint,
    );
  }
}
