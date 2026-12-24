import type { CastleFigureProps } from './CastleFigure';
import {
  addCastleFigure,
  CASTLE_BLEED,
  CASTLE_OUTLINE,
  CASTLE_SEAM,
  castleInk,
  mapHairline,
} from '@/features/world/rendering/castle';
import { svgPath } from '@/features/world/rendering/path';
import { useTheme } from '@/theme';

/**
 * SVG, because this is drawn while CanvasKit is still on its way, and Skia may not
 * be imported before it arrives: see WorldMap.web.tsx.
 */
export function CastleFigure({ marker, tileSize, ground }: CastleFigureProps) {
  const theme = useTheme();
  const ink = castleInk(marker, theme, ground);
  const bleed = tileSize * CASTLE_BLEED;
  const side = tileSize + bleed * 2;
  const hairline = mapHairline(tileSize);
  const path = svgPath();
  addCastleFigure(path, marker, { x: bleed, y: bleed, width: tileSize, height: tileSize });
  const d = path.toString();

  return (
    <svg aria-hidden width={side} height={side} style={{ display: 'block', pointerEvents: 'none' }}>
      <path d={d} fill="none" stroke={ink.edge} strokeWidth={hairline * CASTLE_OUTLINE} />
      <path d={d} fill={ink.fill} />
      <path d={d} fill="none" stroke={ink.edge} strokeWidth={hairline * CASTLE_SEAM} />
    </svg>
  );
}
