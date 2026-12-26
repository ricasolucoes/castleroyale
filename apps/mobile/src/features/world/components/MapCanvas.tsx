import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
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
import Animated, {
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import type { WorldTile } from '@castleroyale/contracts';

import { CityPlates, type NamedMarker } from '@/features/world/components/CityPlates';
import { useMapArt } from '@/features/world/components/useMapArt';
import { ZoomControls } from '@/features/world/components/ZoomControls';
import {
  cityBearing,
  clampCamera,
  homeCamera,
  isAwayFromHome,
  mapOrigin,
  panCamera,
  revealTile,
  SELECTION_GAP,
  tileAtPoint,
  tileExtent,
  tileSizeForFrame,
  zoomCamera,
  type MapCamera,
  type MapFrame,
  type MapView,
} from '@/features/world/rendering/camera';
import {
  addCastleFigure,
  CASTLE_OUTLINE,
  CASTLE_OUTLINE_NEAR,
  CASTLE_SEAM,
  castleInk,
  mapHairline,
} from '@/features/world/rendering/castle';
import { type TileBounds } from '@/features/world/rendering/cull';
import { buildMapDrawCommands } from '@/features/world/rendering/commands';
import { drawField, drawPlacements } from '@/features/world/rendering/drawScenery';
import { MARK_INK, mapInks } from '@/features/world/rendering/ink';
import { lodForTileSize } from '@/features/world/rendering/lod';
import {
  addRoadBed,
  addWheelMarks,
  ROAD_BED_OPACITY,
  ROAD_BED_WIDTH,
  type RoadLinks,
} from '@/features/world/rendering/road';
import { buildScenery } from '@/features/world/rendering/scenery';
import {
  clampZoom,
  steppedZoom,
  useCameraStore,
  zoomLimit,
} from '@/features/world/state/cameraStore';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { Button } from '@/shared/components/Button';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type MapCanvasProps = {
  /** Everything loaded. The map reaches as far as these do. */
  tiles: readonly WorldTile[];
  /** The window that sets the scale at zoom 1: it fits across the shortest edge. */
  bounds: TileBounds;
  playerX: number;
  playerY: number;
  cities?: readonly NamedMarker[];
  /** Drawn as a reticle when it falls inside the loaded map. */
  selectedX?: number | null;
  selectedY?: number | null;
  /** Height of the sheet open over the map, so the selected tile is kept above it. 0 until measured. */
  coveredBottom?: number;
  /** Extra controls, in the corner opposite the one that returns to the city. */
  actions?: ReactNode;
  onTilePress?: (x: number, y: number) => void;
  /**
   * What a screen reader says of the drawing, as one image, where the cities are also listed
   * outside it. The controls over the map stay apart.
   */
  imageLabel?: string | null;
};

type Rect = { x: number; y: number; width: number; height: number };

/**
 * Terrain marks, for the map without its pictures: see `useMapArt`.
 *
 * Each terrain draws its own figure inside the tile, so terrain survives being
 * read in greyscale, by a colourblind player, or at a glance while panning.
 * Every mark is stroked into ONE path per terrain and drawn once, which is why
 * this stays cheap enough to run across a full viewport.
 *
 * Insets are fractions of the tile, never pixels: the tile size is derived
 * from the measured frame at runtime, so a pixel inset would drift.
 *
 * Road is not here: its marks depend on the tiles beside it. See `rendering/road.ts`.
 */
function addTerrainMark(path: SkPath, terrain: WorldTile['terrain'], rect: Rect): void {
  const { x, y, width: w, height: h } = rect;

  switch (terrain) {
    // Plains: one tuft of three blades that bend outwards, and nothing else. It is
    // the most common terrain, so its mark has to stay the quietest. The blades
    // curve because straight ones, repeated across the map, read as arrows, and
    // the middle one stands because two alone read as a tick.
    case 'plains':
      path.moveTo(x + w * 0.47, y + h * 0.74);
      path.quadTo(x + w * 0.45, y + h * 0.5, x + w * 0.3, y + h * 0.42);
      path.moveTo(x + w * 0.49, y + h * 0.74);
      path.quadTo(x + w * 0.47, y + h * 0.48, x + w * 0.53, y + h * 0.26);
      path.moveTo(x + w * 0.51, y + h * 0.74);
      path.quadTo(x + w * 0.54, y + h * 0.54, x + w * 0.7, y + h * 0.47);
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

    default:
      return;
  }
}

/** Names a tile's cell, or one beside it, to look a neighbour up. */
function cellKey(rect: Rect, right = 0, down = 0): string {
  return `${Math.round(rect.x / rect.width) + right}:${Math.round(rect.y / rect.height) + down}`;
}

/** Which neighbours of a road tile are road too. */
function linksOf(rect: Rect, cells: ReadonlySet<string>): RoadLinks {
  return {
    up: cells.has(cellKey(rect, 0, -1)),
    down: cells.has(cellKey(rect, 0, 1)),
    left: cells.has(cellKey(rect, -1, 0)),
    right: cells.has(cellKey(rect, 1, 0)),
  };
}

/**
 * Four corner brackets around the selected tile. Pale over a dark edge: gold would
 * melt into the player's own castle, and pale alone is under 3:1 on hills, plains
 * and road.
 *
 * It stays inside the map: the camera stops at the map's sides, so a bracket past
 * the first or last column would be off the screen.
 */
function drawSelectionFrame(
  canvas: SkCanvas,
  inks: ReturnType<typeof mapInks>,
  tile: Rect,
  map: { width: number; height: number },
  strokeWidth: number,
): void {
  const gap = tile.width * SELECTION_GAP;
  // The dark edge is twice as wide as the frame, so it reaches this far off the line.
  const left = Math.max(strokeWidth, tile.x - gap);
  const top = Math.max(strokeWidth, tile.y - gap);
  const right = Math.min(map.width - strokeWidth, tile.x + tile.width + gap);
  const bottom = Math.min(map.height - strokeWidth, tile.y + tile.height + gap);
  const arm = tile.width * 0.34;

  const path = Skia.Path.Make();
  path.moveTo(left, top + arm);
  path.lineTo(left, top);
  path.lineTo(left + arm, top);
  path.moveTo(right - arm, top);
  path.lineTo(right, top);
  path.lineTo(right, top + arm);
  path.moveTo(right, bottom - arm);
  path.lineTo(right, bottom);
  path.lineTo(right - arm, bottom);
  path.moveTo(left + arm, bottom);
  path.lineTo(left, bottom);
  path.lineTo(left, bottom - arm);

  const paint = Skia.Paint();
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeCap(StrokeCap.Square);
  paint.setColor(Skia.Color(inks.dark));
  paint.setStrokeWidth(strokeWidth * 2);
  canvas.drawPath(path, paint);
  paint.setColor(Skia.Color(inks.pale));
  paint.setStrokeWidth(strokeWidth);
  canvas.drawPath(path, paint);
}

/** The veil of the selected tile, under its castle: over it, it would dull what the player picked. */
function drawSelectionVeil(canvas: SkCanvas, inks: ReturnType<typeof mapInks>, tile: Rect): void {
  const path = Skia.Path.Make();
  path.addRect(tile);
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(inks.pale));
  paint.setAlphaf(0.2);
  canvas.drawPath(path, paint);
}

/** How far over its tile a castle still answers to a touch, in tiles. */
const CASTLE_ROOF = 0.45;

/**
 * Animates the camera, keeping where it is going: whatever moves it next starts from
 * there, not from a frame on the way. `withTiming` itself jumps to the end for who
 * asked the system for less motion.
 */
function glideTo(
  camera: SharedValue<MapCamera>,
  destination: SharedValue<MapCamera | null>,
  next: MapCamera,
  duration: number,
): void {
  'worklet';
  destination.value = next;
  camera.value = withTiming(next, { duration }, (finished) => {
    'worklet';
    // Interrupted, the destination already belongs to who interrupted.
    if (finished) destination.value = null;
  });
}

export function MapCanvas(props: MapCanvasProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [frame, setFrame] = useState<MapFrame | null>(null);

  return (
    <View
      style={{ flex: 1, overflow: 'hidden', backgroundColor: theme.color.bg.sunken }}
      accessibilityLabel={props.imageLabel ? undefined : t('world.map_accessibility')}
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
  imageLabel = null,
}: MapCanvasProps & { frame: MapFrame }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const resetTo = useCameraStore((state) => state.resetTo);
  const resetCount = useCameraStore((state) => state.resetCount);
  const selectCoordinate = useCameraStore((state) => state.selectCoordinate);

  const tileSize = tileSizeForFrame(frame, bounds, theme.minTouchTarget);
  const extent = useMemo(() => tileExtent(tiles) ?? bounds, [tiles, bounds]);
  const width = (extent.maxX - extent.minX + 1) * tileSize;
  const height = (extent.maxY - extent.minY + 1) * tileSize;

  // The height of the zoom buttons, which also clears the ones at the bottom.
  const edgeSlack = theme.minTouchTarget * 2;

  const view = useMemo<MapView>(
    () => ({
      frame,
      extent,
      homeX: playerX,
      homeY: playerY,
      tileSize,
      edgeSlack,
      coveredBottom,
    }),
    [frame, extent, playerX, playerY, tileSize, edgeSlack, coveredBottom],
  );

  // The camera lives on the UI thread. React re-renders only when a LOD tier is
  // crossed or the camera leaves or reaches home or a zoom limit, never per pan or zoom frame.
  const [initialCamera] = useState<MapCamera>(() => homeCamera(view));
  const camera = useSharedValue<MapCamera>(initialCamera);
  const directionStyle = useAnimatedStyle(() => {
    const angle = cityBearing(camera.value);
    return { opacity: angle === null ? 0 : 1, transform: [{ rotate: `${angle ?? 0}rad` }] };
  });
  /** Where an animation is taking the camera, or null when none is running. */
  const destination = useSharedValue<MapCamera | null>(null);
  const [lod, setLod] = useState(() => lodForTileSize(tileSize));
  const [isAway, setIsAway] = useState(false);
  const [limit, setLimit] = useState<ReturnType<typeof zoomLimit>>(null);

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

  useAnimatedReaction(
    () => {
      'worklet';
      return isAwayFromHome(camera.value, view);
    },
    (next, previous) => {
      'worklet';
      if (next !== previous) {
        runOnJS(setIsAway)(next);
      }
    },
  );

  useAnimatedReaction(
    () => {
      'worklet';
      return zoomLimit((destination.value ?? camera.value).zoom);
    },
    (next, previous) => {
      'worklet';
      if (next !== previous) {
        runOnJS(setLimit)(next);
      }
    },
  );

  // Apart from the theme, so that a worklet does not copy all of it to the UI thread.
  const { base: glideTime } = theme.motion;

  // One effect for everything that moves the camera from outside a gesture: two
  // of them could each start from a camera the other had not written yet.
  const citiesNow = useRef(cities);
  useEffect(() => {
    // Not a reason to move: only what a move takes into account.
    citiesNow.current = cities;
  }, [cities]);
  const answeredReset = useRef(resetCount);
  const lastHome = useRef(initialCamera);
  useEffect(() => {
    const previousHome = lastHome.current;
    const home = homeCamera(view);
    lastHome.current = home;
    const isReset = answeredReset.current !== resetCount;
    answeredReset.current = resetCount;
    const places = citiesNow.current.map(({ x, y }) => ({ x, y }));

    // On the UI thread, in turn with the gestures and the zoom buttons.
    runOnUI(() => {
      'worklet';
      if (isReset) {
        destination.value = null;
        camera.value = home;
        return;
      }

      const current = destination.value ?? camera.value;
      // Until the player moves it, a camera at home follows the home of the new view.
      const isHome =
        current.x === previousHome.x &&
        current.y === previousHome.y &&
        current.zoom === previousHome.zoom;
      // A new frame, new terrain or a sheet opening or closing moves the limits.
      const next =
        // Before the sheet is measured, a first move would be to the wrong place.
        selectedX !== null && selectedY !== null && view.coveredBottom > 0
          ? revealTile({ x: selectedX, y: selectedY }, current, view, places)
          : isHome
            ? home
            : clampCamera(current, view);
      if (next.x !== current.x || next.y !== current.y) {
        glideTo(camera, destination, next, glideTime);
      }
    })();
  }, [
    camera,
    destination,
    view,
    resetCount,
    selectedX,
    selectedY,
    glideTime,
  ]);

  const stepZoom = (direction: 1 | -1) => {
    selectionFeedback();
    runOnUI(() => {
      'worklet';
      const from = destination.value ?? camera.value;
      const zoom = steppedZoom(from.zoom, direction);
      if (zoom === from.zoom) return;
      const next = zoomCamera(from, zoom, view.frame.width / 2, view.frame.height / 2, view);
      glideTo(camera, destination, next, glideTime);
    })();
  };

  const art = useMapArt();
  const scenery = useMemo(
    () => buildScenery({ tiles, cities, bounds: extent }),
    [tiles, cities, extent],
  );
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
    const hairline = mapHairline(tileSize);
    const inks = mapInks(theme);
    const selection =
      selectedX !== null &&
      selectedY !== null &&
      selectedX >= extent.minX &&
      selectedX <= extent.maxX &&
      selectedY >= extent.minY &&
      selectedY <= extent.maxY
        ? {
            x: (selectedX - extent.minX) * tileSize,
            y: (selectedY - extent.minY) * tileSize,
            width: tileSize,
            height: tileSize,
          }
        : null;
    const finish = () => {
      // The frame of the selected tile, over everything.
      if (selection) {
        drawSelectionFrame(canvas, inks, selection, { width, height }, Math.max(1.5, hairline * 1.5));
      }
      const nextPicture = recorder.finishRecordingAsPicture();
      recorder.dispose();
      return nextPicture;
    };

    // Nothing for the moment the pictures take to open: the other map would only blink.
    if (art.status === 'loading') return finish();
    if (art.status === 'ready') {
      drawField(canvas, art.ground, { width, height, minX: extent.minX, minY: extent.minY }, tileSize);
      drawPlacements(canvas, art.sprites, scenery.ground, tileSize);
      if (selection) drawSelectionVeil(canvas, inks, selection);
      drawPlacements(canvas, art.sprites, scenery.standing, tileSize);
      return finish();
    }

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
          if (command.terrain === 'road') {
            const bedPath = Skia.Path.Make();
            const cells = new Set(command.rects.map((rect) => cellKey(rect)));
            for (const rect of command.rects) {
              const links = linksOf(rect, cells);
              addRoadBed(bedPath, rect, links);
              addWheelMarks(markPath, rect, links);
            }
            const bedPaint = Skia.Paint();
            bedPaint.setColor(Skia.Color(terrain.detail));
            bedPaint.setAlphaf(ROAD_BED_OPACITY);
            bedPaint.setStyle(PaintStyle.Stroke);
            bedPaint.setStrokeWidth(tileSize * ROAD_BED_WIDTH);
            bedPaint.setStrokeCap(StrokeCap.Round);
            canvas.drawPath(bedPath, bedPaint);
          } else {
            for (const rect of command.rects) {
              addTerrainMark(markPath, command.terrain, rect);
            }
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

    // 3. The selected tile.
    if (selection) drawSelectionVeil(canvas, inks, selection);

    // 4. Cities: a filled castle once a tile is big enough to hold one, a dot below that.
    for (const command of commands) {
      if (command.kind !== 'marker') continue;
      const ink = castleInk(command.marker, theme);
      const paint = Skia.Paint();
      paint.setColor(Skia.Color(ink.fill));

      if (lod === 'far') {
        for (const point of command.points) {
          canvas.drawCircle(point.cx, point.cy, point.r, paint);
        }
        continue;
      }

      const castlePath = Skia.Path.Make();
      const crownGap = Skia.Path.Make();
      for (const point of command.points) {
        const tile = {
          x: point.cx - tileSize * 0.5,
          y: point.cy - tileSize * 0.5,
          width: tileSize,
          height: tileSize,
        };
        addCastleFigure(castlePath, command.marker, tile, crownGap);
      }
      const edgePaint = Skia.Paint();
      edgePaint.setColor(Skia.Color(ink.edge));
      if (lod === 'near' && command.marker === 'player') canvas.drawPath(crownGap, edgePaint);
      edgePaint.setStyle(PaintStyle.Stroke);
      edgePaint.setStrokeWidth(hairline * (lod === 'near' ? CASTLE_OUTLINE_NEAR : CASTLE_OUTLINE));
      canvas.drawPath(castlePath, edgePaint);
      canvas.drawPath(castlePath, paint);
      edgePaint.setStrokeWidth(hairline * CASTLE_SEAM);
      canvas.drawPath(castlePath, edgePaint);
    }

    return finish();
  }, [art, scenery, commands, theme, width, height, lod, tileSize, selectedX, selectedY, extent]);

  const selectAt = (pointX: number, pointY: number) => {
    const tile = tileAtPoint(
      pointX,
      pointY,
      camera.value,
      view,
      cities,
      theme.minTouchTarget,
      art.status === 'ready' ? CASTLE_ROOF : 0,
    );
    if (!tile) return;

    selectionFeedback();
    selectCoordinate(tile.x, tile.y);
    onTilePress?.(tile.x, tile.y);
  };

  // How far a finger may wander and still be tapping. Just under the 15pt at which
  // the web pan takes over, so no movement is both a tap and a drag, or neither.
  const tapSlop = theme.minTouchTarget / 3;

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
    const movedX = nativeEvent.pageX - start.pageX;
    const movedY = nativeEvent.pageY - start.pageY;
    if (Math.hypot(movedX, movedY) > tapSlop) return;
    selectAt(start.x + movedX, start.y + movedY);
  };

  const navigate = Gesture.Simultaneous(
    Gesture.Pan()
      // Android follows the last finger by default, which drags the map during a pinch.
      .averageTouches(true)
      .onChange((event) => {
        'worklet';
        destination.value = null;
        camera.value = panCamera(camera.value, event.changeX, event.changeY, view);
      }),
    Gesture.Pinch().onChange((event) => {
      'worklet';
      destination.value = null;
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
  // fires and the tap has to come from the gesture layer. It races the others, but
  // a race is only decided when a gesture starts: beside a pan already running,
  // as after a lost `pointerup`, the tap needs its own limit not to end a drag by
  // selecting a tile.
  const gesture =
    Platform.OS === 'web'
      ? Gesture.Race(
          navigate,
          Gesture.Tap()
            .runOnJS(true)
            .maxDistance(tapSlop)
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
        <View
          collapsable={false}
          style={StyleSheet.absoluteFill}
          {...(imageLabel && {
            accessible: true,
            accessibilityRole: 'image',
            accessibilityLabel: imageLabel,
          })}
        >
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
      {art.status === 'ready' && <CityPlates cities={cities} camera={camera} view={view} />}
      {selectedX === null && <ZoomControls limit={limit} onStep={stepZoom} />}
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
            // The outlined button is taller than its neighbour, which must not
            // move when it appears.
            alignItems: 'flex-end',
            gap: theme.spacing.sm,
          }}
        >
          {actions}
          {isAway && (
            <View style={{ marginLeft: 'auto', maxWidth: '100%', justifyContent: 'center' }}>
              <Button
                title={t('world.reset_to_city')}
                accessibilityLabel={t('world.reset_to_city')}
                variant="secondary"
                isLarge={isTablet}
                style={{
                  minWidth: theme.minTouchTarget,
                  minHeight: theme.minTouchTarget,
                }}
                onPress={() => {
                  selectionFeedback();
                  resetTo(playerX, playerY);
                }}
              />
              <Animated.View
                aria-hidden
                pointerEvents="none"
                style={[{ position: 'absolute', left: theme.spacing.xs }, directionStyle]}
              >
                <MaterialCommunityIcons
                  name="arrow-right-thick"
                  size={theme.spacing.lg}
                  allowFontScaling={false}
                  color={theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold}
                />
              </Animated.View>
            </View>
          )}
        </View>
      )}
    </>
  );
}
