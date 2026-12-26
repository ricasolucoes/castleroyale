import {
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia';

import sprites from '../../../../assets/map/map_sprites.json';
import { GROUND_TILES, spriteRect, type Placement, type Sprite, type SpriteName } from './scenery';

const SPRITES: Record<SpriteName, Sprite> = sprites;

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
  let shade: ReturnType<typeof Skia.Paint> | undefined;
  for (const placement of placements) {
    const sprite = SPRITES[placement.sprite];
    const { x, y, width, height } = spriteRect(placement, sprite);
    if (placement.sprite.startsWith('bridge_')) {
      if (!shade) {
        shade = Skia.Paint();
        shade.setShader(
          Skia.Shader.MakeRadialGradient(
            Skia.Point(0, 0),
            1,
            [Skia.Color('#06191ed9'), Skia.Color('#07212b99'), Skia.Color('#08222b00')],
            [0, 0.56, 1],
            TileMode.Clamp,
          ),
        );
      }
      // Project the deck onto the water, leaving the abutments in sunlight.
      const eastWest = placement.sprite.startsWith('bridge_we');
      canvas.save();
      canvas.translate((placement.x + 0.09) * tileSize, (placement.y + 0.08) * tileSize);
      canvas.scale(tileSize * (eastWest ? 0.61 : 0.49), tileSize * (eastWest ? 0.48 : 0.63));
      canvas.drawCircle(0, 0, 1, shade);
      canvas.restore();
    }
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
