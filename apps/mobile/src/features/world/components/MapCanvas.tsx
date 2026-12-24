import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import {
  Canvas,
  Group,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  type SkCanvas,
  type SkPath,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  runOnJS,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { WorldTile } from '@castleroyale/contracts';
import { palette } from '@castleroyale/tooling/design-tokens';

import {
  clampCamera,
  homeCamera,
  mapOrigin,
  panCamera,
  revealTile,
  tileAtPoint,
  tileExtent,
  tileSizeForFrame,
  zoomCamera,
  type MapCamera,
  type MapFrame,
  type MapView,
} from '@/features/world/rendering/camera';
import { type TileBounds } from '@/features/world/rendering/cull';
import { buildMapDrawCommands, type MapMarker } from '@/features/world/rendering/commands';
import { MARK_INK, mapInks } from '@/features/world/rendering/ink';
import { lodForTileSize } from '@/features/world/rendering/lod';
import { clampZoom, useCameraStore } from '@/features/world/state/cameraStore';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Button } from '@/shared/components/Button';
import { useTheme, type AppTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type MapCanvasProps = {
  /** Everything loaded. The map reaches as far as these do. */
  tiles: readonly WorldTile[];
  /** The window that sets the scale at zoom 1: it fits across the shortest edge. */
  bounds: TileBounds;
  playerX: number;
  playerY: number;
  cities?: readonly MapMarker[];
  /** Drawn as a reticle when it falls inside the loaded map. */
  selectedX?: number | null;
  selectedY?: number | null;
  /** Height of the sheet open over the map, so the selected tile is kept above it. */
  coveredBottom?: number;
  /** Extra controls, beside the one that returns to the city. */
  actions?: ReactNode;
  onTilePress?: (x: number, y: number) => void;
};

/**
 * The gold of the selection and of the player's city, and the edge around that
 * city. Both sit on terrain, which is the same in both themes, so both come from
 * the dark palette: the light gold is tuned for light surfaces and sinks into it.
 */
const MAP_GOLD = palette.dark.accent.gold;
const MAP_GOLD_EDGE = palette.dark.hud.panel;

type Rect = { x: number; y: number; width: number; height: number };

/**
 * Terrain marks.
 *
 * Each terrain draws its own figure inside the tile, so terrain survives being
 * read in greyscale, by a colourblind player, or at a glance while panning.
 * Every mark is stroked into ONE path per terrain and drawn once, which is why
 * this stays cheap enough to run across a full viewport.
 *
 * Insets are fractions of the tile, never pixels: the tile size is derived
 * from the measured frame at runtime, so a pixel inset would drift.
 */
function addTerrainMark(
  path: SkPath,
  terrain: WorldTile['terrain'],
  rect: Rect,
  runsDown: boolean,
): void {
  const { x, y, width: w, height: h } = rect;

  switch (terrain) {
    // Plains: Organic wheat and grass tufts across fertile fields.
    case 'plains':
      // Left grass / wheat tuft
      path.moveTo(x + w * 0.25, y + h * 0.7);
      path.quadTo(x + w * 0.2, y + h * 0.45, x + w * 0.32, y + h * 0.35);
      path.moveTo(x + w * 0.25, y + h * 0.7);
      path.quadTo(x + w * 0.3, y + h * 0.5, x + w * 0.4, y + h * 0.4);
      // Right grass / wheat tuft
      path.moveTo(x + w * 0.65, y + h * 0.65);
      path.quadTo(x + w * 0.6, y + h * 0.4, x + w * 0.72, y + h * 0.3);
      path.moveTo(x + w * 0.65, y + h * 0.65);
      path.quadTo(x + w * 0.7, y + h * 0.48, x + w * 0.8, y + h * 0.38);
      // Subtle field furrow
      path.moveTo(x + w * 0.15, y + h * 0.8);
      path.lineTo(x + w * 0.85, y + h * 0.8);
      return;

    // Forest: Clustered conifer pines and dense canopies with trunks and foliage.
    case 'forest':
      // Central majestic pine
      path.moveTo(x + w * 0.5, y + h * 0.78);
      path.lineTo(x + w * 0.5, y + h * 0.86); // trunk
      path.moveTo(x + w * 0.34, y + h * 0.76);
      path.lineTo(x + w * 0.5, y + h * 0.24);
      path.lineTo(x + w * 0.66, y + h * 0.76);
      path.lineTo(x + w * 0.34, y + h * 0.76);
      // Middle foliage tier
      path.moveTo(x + w * 0.38, y + h * 0.58);
      path.lineTo(x + w * 0.5, y + h * 0.42);
      path.lineTo(x + w * 0.62, y + h * 0.58);
      // Left companion pine
      path.moveTo(x + w * 0.2, y + h * 0.8);
      path.lineTo(x + w * 0.32, y + h * 0.44);
      path.lineTo(x + w * 0.44, y + h * 0.8);
      // Right companion pine
      path.moveTo(x + w * 0.56, y + h * 0.82);
      path.lineTo(x + w * 0.68, y + h * 0.46);
      path.lineTo(x + w * 0.8, y + h * 0.82);
      return;

    // Hills: Rolling layered earthen crests with sunlit ridges.
    case 'hills':
      // Foreground rounded hill
      path.moveTo(x + w * 0.12, y + h * 0.75);
      path.quadTo(x + w * 0.38, y + h * 0.32, x + w * 0.64, y + h * 0.75);
      // Background higher crest
      path.moveTo(x + w * 0.42, y + h * 0.72);
      path.quadTo(x + w * 0.68, y + h * 0.28, x + w * 0.9, y + h * 0.72);
      // Slope contour curve
      path.moveTo(x + w * 0.24, y + h * 0.6);
      path.quadTo(x + w * 0.38, y + h * 0.48, x + w * 0.52, y + h * 0.6);
      return;

    // Mountains: Jagged dual alpine summits with snow-crested peaks and rock ridges.
    case 'mountains':
      // Primary colossal peak
      path.moveTo(x + w * 0.14, y + h * 0.82);
      path.lineTo(x + w * 0.48, y + h * 0.18);
      path.lineTo(x + w * 0.82, y + h * 0.82);
      // Center crag ridge
      path.moveTo(x + w * 0.48, y + h * 0.18);
      path.lineTo(x + w * 0.44, y + h * 0.5);
      path.lineTo(x + w * 0.54, y + h * 0.82);
      // Snowcap line
      path.moveTo(x + w * 0.38, y + h * 0.38);
      path.lineTo(x + w * 0.48, y + h * 0.44);
      path.lineTo(x + w * 0.58, y + h * 0.38);
      // Secondary rear peak
      path.moveTo(x + w * 0.56, y + h * 0.68);
      path.lineTo(x + w * 0.74, y + h * 0.32);
      path.lineTo(x + w * 0.92, y + h * 0.8);
      return;

    // River: Winding double-bank river channel with water flow currents.
    case 'river':
      // Northern bank
      path.moveTo(x, y + h * 0.38);
      path.quadTo(x + w * 0.25, y + h * 0.18, x + w * 0.5, y + h * 0.38);
      path.quadTo(x + w * 0.75, y + h * 0.58, x + w, y + h * 0.38);
      // Southern bank
      path.moveTo(x, y + h * 0.62);
      path.quadTo(x + w * 0.25, y + h * 0.42, x + w * 0.5, y + h * 0.62);
      path.quadTo(x + w * 0.75, y + h * 0.82, x + w, y + h * 0.62);
      // Water current flow ripples
      path.moveTo(x + w * 0.2, y + h * 0.32);
      path.quadTo(x + w * 0.35, y + h * 0.26, x + w * 0.48, y + h * 0.48);
      path.moveTo(x + w * 0.56, y + h * 0.54);
      path.quadTo(x + w * 0.7, y + h * 0.72, x + w * 0.84, y + h * 0.54);
      return;

    // Road: a pair of wheel ruts, along the way it runs.
    case 'road':
      for (const rut of [0.34, 0.66]) {
        if (runsDown) {
          path.moveTo(x + w * rut, y);
          path.lineTo(x + w * rut, y + h);
        } else {
          path.moveTo(x, y + h * rut);
          path.lineTo(x + w, y + h * rut);
        }
      }
      return;

    default:
      return;
  }
}

/** Names the cell `down` rows below a tile's own, to look its neighbour up. */
function cellKey(rect: Rect, down: number): string {
  return `${Math.round(rect.x / rect.width)}:${Math.round(rect.y / rect.height) + down}`;
}

/** Draw a medieval citadel/castle for city markers. */
function addCastleFigure(path: SkPath, marker: 'player' | 'city', rect: Rect): void {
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

  // What tells the two apart without colour: a crown over the player's own keep,
  // a banner on a pole over anyone else's.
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
  } else {
    path.moveTo(cx, top);
    path.lineTo(cx, top - ch * 0.42);
    path.lineTo(cx + cw * 0.34, top - ch * 0.28);
    path.lineTo(cx, top - ch * 0.14);
  }
}

/** The reticle on the selected tile: four corner brackets and heraldic highlight. */
function drawSelection(canvas: SkCanvas, theme: AppTheme, rect: Rect, strokeWidth: number): void {
  const { x, y, width: w, height: h } = rect;

  // Luminous golden highlight over the selected tile
  const fillPath = Skia.Path.Make();
  fillPath.addRect(Skia.XYWHRect(x, y, w, h));
  const fillPaint = Skia.Paint();
  fillPaint.setColor(Skia.Color(MAP_GOLD));
  fillPaint.setAlphaf(0.18);
  canvas.drawPath(fillPath, fillPaint);

  const paint = Skia.Paint();
  paint.setColor(Skia.Color(MAP_GOLD));
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(strokeWidth);

  const path = Skia.Path.Make();
  const arm = Math.max(2, Math.min(w, h) * 0.32);

  path.moveTo(x, y + arm);
  path.lineTo(x, y);
  path.lineTo(x + arm, y);
  path.moveTo(x + w - arm, y);
  path.lineTo(x + w, y);
  path.lineTo(x + w, y + arm);
  path.moveTo(x + w, y + h - arm);
  path.lineTo(x + w, y + h);
  path.lineTo(x + w - arm, y + h);
  path.moveTo(x + arm, y + h);
  path.lineTo(x, y + h);
  path.lineTo(x, y + h - arm);

  // Gold alone is under 3:1 on hills, plains and road: the dark edge carries it.
  const edgePaint = Skia.Paint();
  edgePaint.setColor(Skia.Color(mapInks(theme).dark));
  edgePaint.setStyle(PaintStyle.Stroke);
  edgePaint.setStrokeWidth(strokeWidth * 2);
  edgePaint.setStrokeCap(StrokeCap.Square);
  canvas.drawPath(path, edgePaint);
  canvas.drawPath(path, paint);
}

export function MapCanvas(props: MapCanvasProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [frame, setFrame] = useState<MapFrame | null>(null);

  return (
    <View
      style={{ flex: 1, overflow: 'hidden', backgroundColor: theme.color.bg.sunken }}
      accessibilityLabel={t('world.map_accessibility')}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setFrame((current) =>
          current?.width === width && current.height === height ? current : { width, height },
        );
      }}
    >
      {/* Nothing is drawn, or tappable, at a guessed size: a map that appears
          small and then grows reads a tap against a grid no longer on screen. */}
      {frame && frame.width > 0 && frame.height > 0 && <MapScene {...props} frame={frame} />}
    </View>
  );
}

function MapScene({
  frame,
  tiles,
  bounds,
  playerX,
  playerY,
  cities = [],
  selectedX = null,
  selectedY = null,
  coveredBottom = 0,
  actions,
  onTilePress,
}: MapCanvasProps & { frame: MapFrame }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const resetTo = useCameraStore((state) => state.resetTo);
  const resetCount = useCameraStore((state) => state.resetCount);
  const selectCoordinate = useCameraStore((state) => state.selectCoordinate);

  const tileSize = tileSizeForFrame(frame, bounds, theme.minTouchTarget);
  const extent = useMemo(() => tileExtent(tiles) ?? bounds, [tiles, bounds]);
  const width = (extent.maxX - extent.minX + 1) * tileSize;
  const height = (extent.maxY - extent.minY + 1) * tileSize;

  const view = useMemo<MapView>(
    () => ({
      frame,
      extent,
      homeX: playerX,
      homeY: playerY,
      tileSize,
      edgeSlack: theme.minTouchTarget * 2,
      coveredBottom,
    }),
    [frame, extent, playerX, playerY, tileSize, theme.minTouchTarget, coveredBottom],
  );

  // The camera lives on the UI thread. React re-renders only when a LOD tier is
  // crossed, never per pan or zoom frame.
  const [initialCamera] = useState<MapCamera>(() => homeCamera(view));
  const camera = useSharedValue<MapCamera>(initialCamera);
  const [lod, setLod] = useState(() => lodForTileSize(tileSize));

  useAnimatedReaction(
    () => {
      'worklet';
      return lodForTileSize(tileSize * camera.value.zoom);
    },
    (next, previous) => {
      'worklet';
      if (next !== previous) {
        runOnJS(setLod)(next);
      }
    },
  );

  // One effect for everything that moves the camera from outside a gesture: two
  // of them could each start from a camera the other had not written yet.
  const answeredReset = useRef(resetCount);
  const lastHome = useRef(initialCamera);
  useEffect(() => {
    const current = camera.value;
    const home = lastHome.current;
    // Until the player moves it, a camera at home follows the home of the new view.
    const isHome = current.x === home.x && current.y === home.y && current.zoom === home.zoom;
    lastHome.current = homeCamera(view);
    if (answeredReset.current !== resetCount) {
      answeredReset.current = resetCount;
      camera.value = lastHome.current;
      return;
    }

    // A new frame, new terrain or a sheet opening or closing moves the limits.
    const next =
      selectedY !== null
        ? revealTile(selectedY, current, view, theme.minTouchTarget)
        : isHome
          ? lastHome.current
          : clampCamera(current, view);
    if (next.x !== current.x || next.y !== current.y) {
      camera.value = withTiming(next, { duration: theme.motion.base });
    }
  }, [camera, view, resetCount, selectedX, selectedY, theme.minTouchTarget, theme.motion.base]);

  const commands = useMemo(
    () => buildMapDrawCommands({ tiles, markers: cities, bounds: extent, tileSize, lod }),
    [tiles, cities, extent, tileSize, lod],
  );

  // Recorded once and replayed under the camera's transform. Nothing here may
  // depend on the camera itself.
  const picture = useMemo(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    // At the far tier the marks would collapse into noise a pixel wide.
    const drawsTerrainDetail = lod !== 'far';
    const hairline = Math.max(1, tileSize * 0.04);
    const inks = mapInks(theme);

    // 1. Draw terrain base fills
    for (const command of commands) {
      if (command.kind === 'terrain') {
        const terrain = theme.terrainColors[command.terrain];
        const path = Skia.Path.Make();
        for (const rect of command.rects) {
          path.addRect(rect);
        }
        const paint = Skia.Paint();
        paint.setColor(Skia.Color(terrain.base));
        canvas.drawPath(path, paint);

        if (drawsTerrainDetail) {
          const markPath = Skia.Path.Make();
          const cells = new Set(command.rects.map((rect) => cellKey(rect, 0)));
          for (const rect of command.rects) {
            const runsDown = cells.has(cellKey(rect, -1)) || cells.has(cellKey(rect, 1));
            addTerrainMark(markPath, command.terrain, rect, runsDown);
          }
          const markPaint = Skia.Paint();
          const { ink, opacity } = MARK_INK[command.terrain];
          markPaint.setColor(Skia.Color(inks[ink]));
          markPaint.setAlphaf(opacity);
          markPaint.setStyle(PaintStyle.Stroke);
          markPaint.setStrokeWidth(hairline);
          canvas.drawPath(markPath, markPaint);
        }
      }
    }

    // 2. Grid: the top and left edge of every tile, enough to count tiles by eye.
    const gridPath = Skia.Path.Make();
    for (const command of commands) {
      if (command.kind !== 'terrain') continue;
      for (const rect of command.rects) {
        gridPath.moveTo(rect.x, rect.y + rect.height);
        gridPath.lineTo(rect.x, rect.y);
        gridPath.lineTo(rect.x + rect.width, rect.y);
      }
    }
    const gridPaint = Skia.Paint();
    gridPaint.setColor(Skia.Color(theme.color.hud.panel));
    gridPaint.setAlphaf(0.35);
    gridPaint.setStyle(PaintStyle.Stroke);
    gridPaint.setStrokeWidth(1);
    canvas.drawPath(gridPath, gridPaint);

    // 3. Cities: a filled castle once a tile is big enough to hold one, a dot below that.
    for (const command of commands) {
      if (command.kind !== 'marker') continue;
      const isPlayer = command.marker === 'player';
      const color = isPlayer ? MAP_GOLD : theme.color.text.primary;
      const paint = Skia.Paint();
      paint.setColor(Skia.Color(color));

      if (command.shape === 'ring' || lod === 'far') {
        if (command.shape === 'ring') {
          paint.setStyle(PaintStyle.Stroke);
          paint.setStrokeWidth(hairline);
        }
        for (const point of command.points) {
          canvas.drawCircle(point.cx, point.cy, point.r, paint);
        }
        continue;
      }

      const castlePath = Skia.Path.Make();
      for (const point of command.points) {
        addCastleFigure(castlePath, command.marker, {
          x: point.cx - tileSize * 0.5,
          y: point.cy - tileSize * 0.5,
          width: tileSize,
          height: tileSize,
        });
      }
      // The edge goes under the fill, so a castle stands off any terrain, and
      // again thinly over it, to keep the towers and the gate apart. It has to
      // oppose the fill: `hud.panel` does for the other cities, whose fill swaps
      // with the theme, but on the light theme it is too pale around gold.
      const edgePaint = Skia.Paint();
      edgePaint.setColor(Skia.Color(isPlayer ? MAP_GOLD_EDGE : theme.color.hud.panel));
      edgePaint.setStyle(PaintStyle.Stroke);
      edgePaint.setStrokeWidth(hairline * 2.5);
      canvas.drawPath(castlePath, edgePaint);
      canvas.drawPath(castlePath, paint);
      edgePaint.setStrokeWidth(hairline * 0.6);
      canvas.drawPath(castlePath, edgePaint);
    }

    // 4. Selection Reticle
    const hasSelection =
      selectedX !== null &&
      selectedY !== null &&
      selectedX >= extent.minX &&
      selectedX <= extent.maxX &&
      selectedY >= extent.minY &&
      selectedY <= extent.maxY;

    if (hasSelection) {
      drawSelection(
        canvas,
        theme,
        {
          x: (selectedX - extent.minX) * tileSize,
          y: (selectedY - extent.minY) * tileSize,
          width: tileSize,
          height: tileSize,
        },
        Math.max(1.5, hairline * 1.5),
      );
    }

    const nextPicture = recorder.finishRecordingAsPicture();
    recorder.dispose();
    return nextPicture;
  }, [commands, theme, width, height, lod, tileSize, selectedX, selectedY, extent]);

  const selectAt = (pointX: number, pointY: number) => {
    const tile = tileAtPoint(pointX, pointY, camera.value, view, cities, theme.minTouchTarget);
    if (!tile) return;

    selectionFeedback();
    selectCoordinate(tile.x, tile.y);
    onTilePress?.(tile.x, tile.y);
  };

  // A native tap, from the finger that started it. The end event alone will not
  // do: on Android its location is relative to whatever view the finger left on.
  const touch = useRef<{ x: number; y: number; pageX: number; pageY: number } | null>(null);
  const startTouch = ({ nativeEvent }: GestureResponderEvent) => {
    const { locationX, locationY, pageX, pageY, touches } = nativeEvent;
    // A second finger voids the whole sequence, whichever finger lifts first.
    touch.current = touches.length > 1 ? null : { x: locationX, y: locationY, pageX, pageY };
  };
  const endTouch = ({ nativeEvent }: GestureResponderEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    selectAt(start.x + nativeEvent.pageX - start.pageX, start.y + nativeEvent.pageY - start.pageY);
  };

  const navigate = Gesture.Simultaneous(
    Gesture.Pan()
      // Android follows the last finger by default, which drags the map during a pinch.
      .averageTouches(true)
      .onChange((event) => {
        'worklet';
        camera.value = panCamera(camera.value, event.changeX, event.changeY, view);
      }),
    Gesture.Pinch().onChange((event) => {
      'worklet';
      camera.value = zoomCamera(
        camera.value,
        clampZoom(camera.value.zoom * event.scaleChange),
        event.focalX,
        event.focalY,
        view,
      );
    }),
  );
  // Skia's web Canvas drops every touch prop, so there `onTouchEnd` below never
  // fires and the tap has to come from the gesture layer. It races the others:
  // a quick drag must not also select the tile it ended on.
  const gesture =
    Platform.OS === 'web'
      ? Gesture.Race(
          navigate,
          Gesture.Tap()
            .runOnJS(true)
            .onEnd((event) => selectAt(event.x, event.y)),
        )
      : navigate;

  const transform = useDerivedValue(() => {
    'worklet';
    const origin = mapOrigin(camera.value, view);
    return [{ translateX: origin.x }, { translateY: origin.y }, { scale: camera.value.zoom }];
  });

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={StyleSheet.absoluteFill}>
          <Canvas
            style={StyleSheet.absoluteFill}
            onTouchStart={startTouch}
            onTouchEnd={endTouch}
            onTouchCancel={() => {
              touch.current = null;
            }}
          >
            <Group transform={transform}>
              <Picture picture={picture} />
            </Group>
          </Canvas>
        </View>
      </GestureDetector>
      {/* The sheet of a selected tile rises over this corner. */}
      {selectedX === null && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: theme.spacing.lg,
            right: theme.spacing.lg,
            bottom: theme.spacing.lg,
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: theme.spacing.sm,
          }}
        >
          {actions}
          <Button
            title={t('world.reset_to_city')}
            accessibilityLabel={t('world.reset_to_city')}
            variant="secondary"
            style={{ minWidth: theme.minTouchTarget, minHeight: theme.minTouchTarget }}
            onPress={() => {
              selectionFeedback();
              resetTo(playerX, playerY);
            }}
          />
        </View>
      )}
    </>
  );
}
