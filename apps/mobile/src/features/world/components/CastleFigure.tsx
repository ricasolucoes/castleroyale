import { useMemo } from 'react';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';

import {
  addCastleFigure,
  CASTLE_BLEED,
  CASTLE_OUTLINE,
  CASTLE_SEAM,
  castleInk,
  mapHairline,
  type CastleMarker,
} from '@/features/world/rendering/castle';
import { useTheme } from '@/theme';

export type CastleFigureProps = {
  marker: CastleMarker;
  /** The tile the castle stands on. The figure itself is `CASTLE_BLEED` larger on every side. */
  tileSize: number;
  /** What it is drawn over. The map, unless said otherwise. */
  ground?: 'map' | 'sheet';
};

/** The castle of the map, outside the map. The browser has its own: see CastleFigure.web.tsx. */
export function CastleFigure({ marker, tileSize, ground }: CastleFigureProps) {
  const theme = useTheme();
  const ink = castleInk(marker, theme, ground);
  const bleed = tileSize * CASTLE_BLEED;
  const side = tileSize + bleed * 2;
  const hairline = mapHairline(tileSize);
  const path = useMemo(() => {
    const figure = Skia.Path.Make();
    addCastleFigure(figure, marker, { x: bleed, y: bleed, width: tileSize, height: tileSize });
    return figure;
  }, [marker, bleed, tileSize]);

  return (
    <Canvas aria-hidden pointerEvents="none" style={{ width: side, height: side }}>
      <Path path={path} color={ink.edge} style="stroke" strokeWidth={hairline * CASTLE_OUTLINE} />
      <Path path={path} color={ink.fill} />
      <Path path={path} color={ink.edge} style="stroke" strokeWidth={hairline * CASTLE_SEAM} />
    </Canvas>
  );
}
