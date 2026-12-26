import {
  BlendMode,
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

// One CPU-backed 16 KiB mask, independent of map size and camera scale.
let channelMask: SkImage | undefined;
function getChannelMask() {
  if (channelMask) return channelMask;
  const surface = Skia.Surface.Make(64, 64);
  if (!surface) return undefined;
  const depth = Skia.Paint();
  depth.setShader(
    Skia.Shader.MakeRadialGradient(
      Skia.Point(32, 32),
      32,
      [Skia.Color('#03334c66'), Skia.Color('#06486240'), Skia.Color('#09697800')],
      [0, 0.55, 1],
      TileMode.Clamp,
    ),
  );
  surface.getCanvas().clear(Skia.Color('transparent'));
  surface.getCanvas().drawCircle(32, 32, 32, depth);
  channelMask = surface.makeImageSnapshot();
  surface.dispose();
  return channelMask;
}

/** Batch dry sand separately from the damp strip aligned to the actual waterline. */
function drawRiverLayer(
  canvas: SkCanvas,
  atlas: SkImage,
  layer: 'shore' | 'water',
  placements: readonly Placement[],
  start: number,
  end: number,
  tileSize: number,
  paint: ReturnType<typeof Skia.Paint>,
): void {
  const sprite = SPRITES[layer];
  const source = Skia.XYWHRect(sprite.x, sprite.y, sprite.width, sprite.height);
  const base = [];
  const channel = [];
  const wetEdge = [];
  const mask = layer === 'water' ? getChannelMask() : undefined;
  for (let i = start; i < end; i++) {
    const point = placements[i]!;
    const size = tileSize * (point.scale ?? 1);
    const x = point.x * tileSize;
    const y = point.y * tileSize;
    const half = size * sprite.tiles * (layer === 'shore' ? 0.54 : 0.5);
    base.push(Skia.RSXform((2 * half) / sprite.width, 0, x - half, y - half));
    if (layer === 'water') {
      const bank = half * 1.095;
      wetEdge.push(Skia.RSXform((2 * bank) / sprite.width, 0, x - bank, y - bank));
    }
    if (mask) {
      const r = size * 0.43;
      channel.push(Skia.RSXform(r / 32, 0, x - r, y - r));
    }
  }
  const sources = Array(base.length).fill(source);
  if (wetEdge.length) {
    // Preserve the alpha of the river bends. Dry sand remains visible farther out.
    const earth = Skia.Paint();
    earth.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color('#523d2ee0'), BlendMode.SrcATop));
    canvas.drawAtlas(atlas, sources, wetEdge, earth);
  }
  canvas.drawAtlas(atlas, sources, base, paint, undefined, undefined, {
    filter: FilterMode.Linear,
    mipmap: MipmapMode.Linear,
  });
  if (mask) {
    const rect = Skia.XYWHRect(0, 0, 64, 64);
    canvas.drawAtlas(mask, Array(channel.length).fill(rect), channel, paint);
  }
}

export function drawPlacements(
  canvas: SkCanvas,
  atlas: SkImage,
  placements: readonly Placement[],
  tileSize: number,
): void {
  const paint = Skia.Paint();
  let shade: ReturnType<typeof Skia.Paint> | undefined;
  for (let index = 0; index < placements.length; index++) {
    const placement = placements[index]!;
    if (placement.sprite === 'water' || placement.sprite === 'shore') {
      const start = index;
      while (placements[index + 1]?.sprite === placement.sprite) index++;
      drawRiverLayer(canvas, atlas, placement.sprite, placements, start, index + 1, tileSize, paint);
      continue;
    }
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
