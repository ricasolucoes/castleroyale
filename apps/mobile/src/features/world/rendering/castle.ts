import { palette } from '@castleroyale/tooling/design-tokens';

import type { AppTheme } from '@/theme';
import type { PathSink } from './path';

type Rect = { x: number; y: number; width: number; height: number };

/** `ally` is the city of another member of the player's alliance. */
export type CastleMarker = 'player' | 'ally' | 'city';

type MarkedCity = { is_player_city: boolean; alliance_tag?: string | null };

/** The tag of the player's alliance, or null when there is none or the server omits it. */
export function playerAllianceTag(cities: readonly MarkedCity[]): string | null {
  return cities.find((city) => city.is_player_city)?.alliance_tag ?? null;
}

/** A tag names one alliance: the server keeps them unique within a world. */
export function castleMarker(city: MarkedCity, playerTag: string | null): CastleMarker {
  if (city.is_player_city) return 'player';
  return playerTag && city.alliance_tag === playerTag ? 'ally' : 'city';
}

/** How far the crown and the outline reach past the tile, as a fraction of it. */
export const CASTLE_BLEED = 0.05;

/** The thin line of the map, and what the castle's own lines are a multiple of. */
export function mapHairline(tileSize: number): number {
  return Math.max(1, tileSize * 0.04);
}

/**
 * The edge goes under the fill, so a castle stands off any terrain, and again
 * thinly over it, to keep the towers and the gate apart.
 */
export const CASTLE_OUTLINE = 2.5;
/**
 * At the near tier, where the full edge is a dark slab around the castle. Too thin to
 * close the gap under the crown, which is then filled apart: see `addCastleFigure`.
 */
export const CASTLE_OUTLINE_NEAR = 1.25;
export const CASTLE_SEAM = 0.6;

/**
 * Terrain is the same in both themes, so the player's gold and its edge both come
 * from the dark palette: the light gold is tuned for light surfaces and sinks into
 * terrain, and the light `hud.panel` is too pale around gold. The other cities
 * swap fill and edge with the theme, allies among them: no other token stands off both
 * the edge and the terrain, so an ally is told by its flags.
 *
 * On a sheet the edge is `hud.edge`: `hud.panel` is almost the sheet's own colour,
 * and with it went the pole that holds the banner to the keep. The bare ground of the
 * loading map is just as dark, and takes the same edge.
 */
export function castleInk(
  marker: CastleMarker,
  theme: Pick<AppTheme, 'color'>,
  ground: 'map' | 'sheet' = 'map',
): { fill: string; edge: string } {
  const edge = ground === 'map' ? 'panel' : 'edge';
  return marker === 'player'
    ? { fill: palette.dark.accent.gold, edge: palette.dark.hud[edge] }
    : { fill: theme.color.text.primary, edge: theme.color.hud[edge] };
}

/**
 * Draw a medieval citadel/castle for city markers. `crownGap` takes the space between
 * the crown and the keep, for who draws an edge too thin to cover it.
 */
export function addCastleFigure(
  path: PathSink,
  marker: CastleMarker,
  rect: Rect,
  crownGap?: PathSink,
): void {
  const { x, y, width: w, height: h } = rect;
  const cx = x + w * 0.5;
  const cw = w * (marker === 'player' ? 0.82 : 0.68);
  const ch = h * (marker === 'player' ? 0.66 : 0.56);
  const left = cx - cw * 0.5;
  const right = cx + cw * 0.5;
  const bottom = y + h * 0.92;
  const towerW = cw * 0.26;
  const towerH = ch * 0.72;
  const keepW = cw * 0.48;
  const keepH = ch * 0.92;

  // Left watchtower with battlements
  path.moveTo(left, bottom);
  path.lineTo(left, bottom - towerH);
  path.lineTo(left + towerW * 0.35, bottom - towerH);
  path.lineTo(left + towerW * 0.35, bottom - towerH + ch * 0.08);
  path.lineTo(left + towerW * 0.65, bottom - towerH + ch * 0.08);
  path.lineTo(left + towerW * 0.65, bottom - towerH);
  path.lineTo(left + towerW, bottom - towerH);
  path.lineTo(left + towerW, bottom);

  // Right watchtower with battlements
  path.moveTo(right - towerW, bottom);
  path.lineTo(right - towerW, bottom - towerH);
  path.lineTo(right - towerW + towerW * 0.35, bottom - towerH);
  path.lineTo(right - towerW + towerW * 0.35, bottom - towerH + ch * 0.08);
  path.lineTo(right - towerW + towerW * 0.65, bottom - towerH + ch * 0.08);
  path.lineTo(right - towerW + towerW * 0.65, bottom - towerH);
  path.lineTo(right, bottom - towerH);
  path.lineTo(right, bottom);

  // Central Great Keep
  const keepLeft = cx - keepW * 0.5;
  const keepRight = cx + keepW * 0.5;
  path.moveTo(keepLeft, bottom);
  path.lineTo(keepLeft, bottom - keepH);
  // Crenellations on the keep roof
  path.lineTo(keepLeft + keepW * 0.25, bottom - keepH);
  path.lineTo(keepLeft + keepW * 0.25, bottom - keepH + ch * 0.08);
  path.lineTo(keepLeft + keepW * 0.45, bottom - keepH + ch * 0.08);
  path.lineTo(keepLeft + keepW * 0.45, bottom - keepH);
  path.lineTo(keepLeft + keepW * 0.55, bottom - keepH);
  path.lineTo(keepLeft + keepW * 0.55, bottom - keepH + ch * 0.08);
  path.lineTo(keepLeft + keepW * 0.75, bottom - keepH + ch * 0.08);
  path.lineTo(keepLeft + keepW * 0.75, bottom - keepH);
  path.lineTo(keepRight, bottom - keepH);
  path.lineTo(keepRight, bottom);

  // Arched Portcullis / Gatehouse
  const gateW = cw * 0.22;
  const gateH = ch * 0.32;
  path.moveTo(cx - gateW * 0.5, bottom);
  path.lineTo(cx - gateW * 0.5, bottom - gateH * 0.6);
  path.quadTo(cx, bottom - gateH, cx + gateW * 0.5, bottom - gateH * 0.6);
  path.lineTo(cx + gateW * 0.5, bottom);

  // What tells them apart without colour: a crown over the player's own keep, a flag
  // with two tails on each tower of an ally, one small pennant over anyone else's keep.
  const top = bottom - keepH;
  if (marker === 'player') {
    const base = top - ch * 0.1;
    path.moveTo(cx - keepW * 0.5, base);
    path.lineTo(cx - keepW * 0.5, base - ch * 0.26);
    path.lineTo(cx - keepW * 0.22, base - ch * 0.12);
    path.lineTo(cx, base - ch * 0.3);
    path.lineTo(cx + keepW * 0.22, base - ch * 0.12);
    path.lineTo(cx + keepW * 0.5, base - ch * 0.26);
    path.lineTo(cx + keepW * 0.5, base);
    path.close();
    // Down to the floor of the crenellations.
    crownGap?.moveTo(keepLeft, base);
    crownGap?.lineTo(keepRight, base);
    crownGap?.lineTo(keepRight, top + ch * 0.08);
    crownGap?.lineTo(keepLeft, top + ch * 0.08);
    crownGap?.close();
  } else if (marker === 'ally') {
    for (const side of [-1, 1]) {
      const pole = cx + side * (cw - towerW) * 0.5;
      const flagTop = bottom - towerH - ch * 0.72;
      const flagBottom = flagTop + ch * 0.34;
      path.moveTo(pole, bottom - towerH);
      path.lineTo(pole, flagTop);
      path.lineTo(pole + side * cw * 0.3, flagTop);
      path.lineTo(pole + side * cw * 0.18, (flagTop + flagBottom) / 2);
      path.lineTo(pole + side * cw * 0.3, flagBottom);
      path.lineTo(pole, flagBottom);
    }
  } else {
    path.moveTo(cx, top);
    path.lineTo(cx, top - ch * 0.42);
    path.lineTo(cx + cw * 0.34, top - ch * 0.28);
    path.lineTo(cx, top - ch * 0.14);
  }
}
