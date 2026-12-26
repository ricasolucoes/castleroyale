import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { act, fireEvent, render, within, type RenderAPI } from '@testing-library/react-native';
import { MapCanvas, type MapCanvasProps } from '../src/features/world/components/MapCanvas';
import { mapInks } from '../src/features/world/rendering/ink';
import { ThemeScope } from '../src/theme';
import { useCameraStore } from '../src/features/world/state/cameraStore';
import type { WorldTile } from '@castleroyale/contracts';
import { MIN_TOUCH_TARGET, palette } from '@castleroyale/tooling/design-tokens';

const PHONE = { width: 412, height: 915, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const mockBeginRecording = jest.fn();
const mockAverageTouches = jest.fn();
const mockSetColor = jest.fn();
type Camera = { x: number; y: number; zoom: number };
type Reaction = {
  prepare: () => unknown;
  react: (next: unknown, previous: unknown) => void;
  previous: unknown;
};
/** The handlers and values that live on the UI thread, driven by hand below. */
const mockUi = {
  pan: null as ((event: { changeX: number; changeY: number }) => void) | null,
  pinch: null as ((event: { scaleChange: number; focalX: number; focalY: number }) => void) | null,
  camera: null as { value: Camera } | null,
  tap: null as ((event: { x: number; y: number }) => void) | null,
  tapMaxDistance: null as number | null,
  reactions: new Set<Reaction>(),
  /** While true an animation stops half way, until `land` ends it. */
  holdsAnimations: false,
  flight: null as { end: Camera; done: ((finished: boolean) => void) | undefined } | null,
  durations: [] as unknown[],
  toReact: jest.fn(),
};

/** What Reanimated does after a frame that changed a shared value. */
function settle() {
  act(() => {
    for (const reaction of mockUi.reactions) {
      const next = reaction.prepare();
      reaction.react(next, reaction.previous);
      reaction.previous = next;
    }
  });
}

/** Ends the animation held half way, unless something moved the camera meanwhile. */
function land() {
  const { end, done } = mockUi.flight!;
  mockUi.flight = null;
  mockUi.camera!.value = end;
  done?.(true);
}

/** Every picture drawn from the sheet of the map, in order. */
const mockDrawImage = jest.fn();
/** The colour of every path, its points and its stroke, in the order they are drawn. */
const mockDrawPath = jest.fn();

jest.mock('@shopify/react-native-skia', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const makePaint = () => {
    const paint = { color: '', strokeWidth: 0, ...unusedSetters };
    return {
      ...paint,
      setColor(color: string) {
        mockSetColor(color);
        this.color = color;
      },
      setStrokeWidth(width: number) {
        this.strokeWidth = width;
      },
    };
  };
  const unusedSetters = {
    setAlphaf: jest.fn(),
    setStyle: jest.fn(),
    setStrokeCap: jest.fn(),
    setShader: jest.fn(),
  };
  const makeRecordingCanvas = () => ({
    drawRect: jest.fn(),
    drawImageRectOptions: (...args: unknown[]) => mockDrawImage(...args),
    drawPath: (path: { points: [number, number][] }, paint: { color: string; strokeWidth: number }) =>
      mockDrawPath(paint.color, path.points, paint.strokeWidth),
    drawCircle: jest.fn(),
  });

  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Canvas: (props: any) => <View testID="skia-canvas" {...props} />,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Picture: (props: any) => <View testID="skia-picture" {...props} />,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Group: (props: any) => <View {...props} />,
    PaintStyle: { Fill: 0, Stroke: 1 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    FilterMode: { Linear: 1 },
    MipmapMode: { Linear: 2 },
    TileMode: { Repeat: 1 },
    Skia: {
      Matrix: () => ({ translate: jest.fn(), scale: jest.fn() }),
      Path: {
        Make: () => {
          const points: [number, number][] = [];
          return {
            points,
            addRect: jest.fn(),
            moveTo: (x: number, y: number) => points.push([x, y]),
            lineTo: (x: number, y: number) => points.push([x, y]),
            quadTo: jest.fn(),
            close: jest.fn(),
          };
        },
      },
      Paint: makePaint,
      Color: (color: string) => color,
      XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }),
      PictureRecorder: () => ({
        beginRecording: (...args: unknown[]) => {
          mockBeginRecording(...args);
          return makeRecordingCanvas();
        },
        finishRecordingAsPicture: () => ({}),
        dispose: jest.fn(),
      }),
    },
  };
});

/** Failed unless a test says otherwise: what it draws then is made of paths, which can be read. */
let mockArt: unknown = { status: 'failed' };
jest.mock('../src/features/world/components/useMapArt', () => ({ useMapArt: () => mockArt }));

jest.mock('react-native-gesture-handler', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    GestureDetector: (props: any) => <View testID="gesture-detector" {...props} />,
    Gesture: {
      Pan: () => ({
        averageTouches: mockAverageTouches.mockReturnThis(),
        onChange(handler: typeof mockUi.pan) {
          mockUi.pan = handler;
          return this;
        },
      }),
      Pinch: () => ({
        onChange(handler: typeof mockUi.pinch) {
          mockUi.pinch = handler;
          return this;
        },
      }),
      Tap: () => ({
        runOnJS() {
          return this;
        },
        maxDistance(distance: number) {
          mockUi.tapMaxDistance = distance;
          return this;
        },
        onEnd(handler: typeof mockUi.tap) {
          mockUi.tap = handler;
          return this;
        },
      }),
      Race: jest.fn(),
      Simultaneous: jest.fn(),
    },
  };
});

jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactMock = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useAnimatedStyle: (read: () => unknown) => read(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useSharedValue: (init: any) => {
      const shared = ReactMock.useRef({ value: init }).current;
      // The other one, the camera's destination, starts empty.
      if (init !== null) mockUi.camera = shared;
      return shared;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useDerivedValue: (read: any) => ({ value: read() }),
    withTiming: (end: Camera, config: unknown, done?: (finished: boolean) => void) => {
      mockUi.durations.push(config);
      if (!mockUi.holdsAnimations) {
        done?.(true);
        return end;
      }
      mockUi.flight?.done?.(false);
      mockUi.flight = { end, done };
      const from = mockUi.camera!.value;
      return {
        x: (from.x + end.x) / 2,
        y: (from.y + end.y) / 2,
        zoom: (from.zoom + end.zoom) / 2,
      };
    },
    runOnUI:
      (fn: (...args: unknown[]) => void) =>
      (...args: unknown[]) =>
        fn(...args),
    useAnimatedReaction: (prepare: Reaction['prepare'], react: Reaction['react']) => {
      const reaction = ReactMock.useRef({ previous: null }).current;
      Object.assign(reaction, { prepare, react });
      mockUi.reactions.add(reaction);
    },
    runOnJS:
      (fn: (value: unknown) => void) =>
      (value: unknown) => {
        mockUi.toReact(value);
        fn(value);
      },
  };
});

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const FRAME = { x: 0, y: 0, width: 360, height: 670 };

/** The map draws nothing until its frame is measured. */
function measure(view: RenderAPI, layout = FRAME): RenderAPI {
  fireEvent(view.getByLabelText('world.map_accessibility'), 'layout', { nativeEvent: { layout } });
  return view;
}

function tilesAround(centerX: number, centerY: number, radius: number): WorldTile[] {
  const tiles: WorldTile[] = [];
  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = centerX - radius; x <= centerX + radius; x++) {
      tiles.push({ id: `${x}:${y}`, region_id: 'r', x, y, terrain: 'plains' });
    }
  }
  return tiles;
}

const HOME = { minX: 20, maxX: 28, minY: 14, maxY: 22 };
const TILES = tilesAround(24, 18, 12);
const CITIES = [{ x: 24, y: 18, is_player_city: true }];

/** The map starts 67pt down the page, under the resource bar. */
const PAGE_TOP = 67;

function touch(view: RenderAPI, phase: 'touchStart' | 'touchEnd', x: number, y: number, fingers = 1) {
  fireEvent(view.getByTestId('skia-canvas'), phase, {
    nativeEvent: {
      locationX: x,
      locationY: y,
      pageX: x,
      pageY: y + PAGE_TOP,
      touches: Array.from({ length: phase === 'touchEnd' ? fingers - 1 : fingers }, () => ({})),
    },
  });
}

function tap(view: RenderAPI, x: number, y: number) {
  touch(view, 'touchStart', x, y);
  touch(view, 'touchEnd', x, y);
}

describe('MapCanvas Component', () => {
  beforeEach(() => {
    mockWindow = PHONE;
    mockBeginRecording.mockClear();
    mockUi.reactions.clear();
    mockUi.toReact.mockClear();
    mockUi.holdsAnimations = false;
    mockUi.flight = null;
    mockUi.durations = [];
    useCameraStore.getState().clearSelection();
  });

  it('draws nothing tappable before its frame is measured', () => {
    const view = render(
      <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} cities={CITIES} />,
    );
    expect(view.queryByTestId('skia-canvas')).toBeNull();
    expect(measure(view).getByTestId('skia-canvas')).toBeTruthy();
  });

  it('becomes one image to a screen reader when the cities are listed outside, its buttons apart', () => {
    const map = (imageLabel: string | null) => (
      <MapCanvas
        tiles={TILES}
        bounds={HOME}
        playerX={24}
        playerY={18}
        cities={CITIES}
        actions={<View accessible accessibilityRole="button" accessibilityLabel="atlas" />}
        imageLabel={imageLabel}
      />
    );
    const view = measure(render(map(null)));
    expect(view.queryByRole('image')).toBeNull();

    view.rerender(map('the map'));
    const image = view.getByRole('image', { name: 'the map' });
    expect(view.queryByLabelText('world.map_accessibility')).toBeNull();
    expect(within(image).queryAllByRole('button')).toHaveLength(0);
    expect(within(image).getByTestId('skia-canvas')).toBeTruthy();
    for (const name of ['world.zoom_in', 'world.zoom_out', 'atlas']) {
      expect(view.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('selects the tile under a native touch on the first measured frame', () => {
    const onTilePress = jest.fn();
    const view = measure(
      render(
        <MapCanvas
          tiles={TILES}
          bounds={HOME}
          playerX={24}
          playerY={18}
          cities={CITIES}
          onTilePress={onTilePress}
        />,
      ),
    );

    tap(view, 180, 335);
    expect(onTilePress).toHaveBeenLastCalledWith(24, 18);
    // Two tiles left and one up, at 44pt a tile.
    tap(view, 180 - 88, 335 - 44);
    expect(onTilePress).toHaveBeenLastCalledWith(22, 17);
    expect(useCameraStore.getState()).toMatchObject({ selectedX: 22, selectedY: 17 });
  });

  it('ignores a two-finger touch, whichever finger lifts first', () => {
    const onTilePress = jest.fn();
    const view = measure(
      render(
        <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} onTilePress={onTilePress} />,
      ),
    );

    touch(view, 'touchStart', 100, 200);
    touch(view, 'touchStart', 200, 300, 2);
    touch(view, 'touchEnd', 200, 300, 2);
    touch(view, 'touchEnd', 100, 200);
    expect(onTilePress).not.toHaveBeenCalled();

    tap(view, 180, 335);
    expect(onTilePress).toHaveBeenCalledTimes(1);
  });

  it('places a tap by the page when it ends over another view', () => {
    const onTilePress = jest.fn();
    const view = measure(
      render(
        <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} onTilePress={onTilePress} />,
      ),
    );

    touch(view, 'touchStart', 180, 335);
    // The location is the button's; only the page position moved with the finger.
    fireEvent(view.getByTestId('skia-canvas'), 'touchEnd', {
      nativeEvent: { locationX: 5, locationY: 3, pageX: 184, pageY: 337 + PAGE_TOP, touches: [] },
    });
    expect(onTilePress).toHaveBeenLastCalledWith(24, 18);
  });

  it.each([
    ['a trembling tap', 8, 6, 1],
    ['a short drag', 12, 12, 0],
    ['a long drag', 90, 100, 0],
  ])('answers %s that ends %i across and %i down with %i selections', (_, dx, dy, times) => {
    const onTilePress = jest.fn();
    const view = measure(
      render(
        <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} onTilePress={onTilePress} />,
      ),
    );

    touch(view, 'touchStart', 180, 335);
    touch(view, 'touchEnd', 180 + dx, 335 + dy);
    expect(onTilePress).toHaveBeenCalledTimes(times);
  });

  it('limits the web tap to less than the 15pt that start a web pan, with room to tremble', () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web');
    try {
      const onTilePress = jest.fn();
      measure(
        render(
          <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} onTilePress={onTilePress} />,
        ),
      );
      expect(mockUi.tapMaxDistance).toBeGreaterThanOrEqual(10);
      expect(mockUi.tapMaxDistance).toBeLessThan(15);
      mockUi.tap!({ x: 180, y: 335 });
      expect(onTilePress).toHaveBeenCalledWith(24, 18);
    } finally {
      os.restore();
    }
  });

  it('pans by the average of the fingers, so a pinch does not drag the map', () => {
    measure(render(<MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} />));
    expect(mockAverageTouches).toHaveBeenCalledWith(true);
  });

  it('does not record the picture again when the city is asked for or a sheet opens', () => {
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18, cities: CITIES };
    const view = measure(render(<MapCanvas {...props} />));
    const recorded = mockBeginRecording.mock.calls.length;

    act(() => useCameraStore.getState().resetTo(24, 18));
    view.rerender(<MapCanvas {...props} coveredBottom={180} />);
    expect(mockBeginRecording).toHaveBeenCalledTimes(recorded);
  });

  describe('with its pictures', () => {
    const picture = { width: () => 1024, makeShaderOptions: jest.fn() };
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const NAMED = [
      { x: 24, y: 18, is_player_city: true, player_name: 'Aureliano', alliance_tag: 'AUR' },
      { x: 25, y: 20, is_player_city: false, player_name: 'Beatriz', alliance_tag: 'AUR' },
      { x: 22, y: 17, is_player_city: false, player_name: 'Baltasar', alliance_tag: null },
      // From a server older than the names, and out of the loaded map.
      { x: 21, y: 21, is_player_city: false },
      { x: 90, y: 90, is_player_city: false, player_name: 'Longe' },
    ];
    beforeEach(() => {
      mockDrawImage.mockClear();
      mockDrawPath.mockClear();
      mockArt = { status: 'ready', ground: picture, sprites: picture };
    });
    afterEach(() => {
      mockArt = { status: 'failed' };
    });
    const inside = { includeHiddenElements: true };

    it('names who lives in each city, and hides that from a screen reader, which has the list', () => {
      const view = measure(render(<MapCanvas {...props} cities={NAMED} />));
      expect(view.getAllByTestId('city-plate', inside)).toHaveLength(3);
      for (const name of ['[AUR] Aureliano', '[AUR] Beatriz', 'Baltasar']) {
        expect(view.getByText(name, inside)).toBeTruthy();
        expect(view.queryByText(name)).toBeNull();
      }
    });

    it('reserves the gold map plate for home, even beside an ally', () => {
      const view = measure(render(<MapCanvas {...props} cities={NAMED} />));
      const plates = view.getAllByTestId('city-plate', inside);
      const gold = plates.filter(
        (plate) => StyleSheet.flatten(plate.props['style']).backgroundColor === palette.dark.accent.gold,
      );
      expect(gold).toHaveLength(1);
      const name = within(gold[0]!).getByText('[AUR] Aureliano', inside);
      expect(StyleSheet.flatten(name.props['style']).color).toBe(palette.dark.hud.panel);
    });

    it('hangs the name under its city, in the middle, once the plate is measured', () => {
      const view = measure(render(<MapCanvas {...props} cities={NAMED.slice(0, 1)} />));
      const plate = () => view.getByTestId('city-plate', inside);
      expect(StyleSheet.flatten(plate().props['style']).opacity).toBe(0);
      const layout = { x: 0, y: 0, width: 100, height: 18 };
      fireEvent(plate(), 'layout', { nativeEvent: { layout } });
      view.rerender(<MapCanvas {...props} cities={NAMED.slice(0, 1)} coveredBottom={1} />);
      const { opacity, transform } = StyleSheet.flatten(plate().props['style']);
      const [{ translateX }, { translateY }] = transform;
      expect(opacity).toBe(1);
      expect(translateX + layout.width / 2).toBeCloseTo(FRAME.width / 2);
      expect(translateY).toBeCloseTo(FRAME.height / 2 + 22);
    });

    it('draws the castles from the sheet, and no line but the frame of the selected tile', () => {
      const view = measure(render(<MapCanvas {...props} cities={NAMED} />));
      expect(mockDrawImage.mock.calls.length).toBeGreaterThan(4);
      expect(mockDrawPath).not.toHaveBeenCalled();
      view.rerender(<MapCanvas {...props} cities={NAMED} selectedX={24} selectedY={18} />);
      // The veil, and the frame in its two inks.
      expect(mockDrawPath).toHaveBeenCalledTimes(3);
    });

    it('draws nothing while they open, instead of blinking from one map to the other', () => {
      mockArt = { status: 'loading' };
      const view = measure(render(<MapCanvas {...props} cities={NAMED} />));
      expect(mockDrawImage).not.toHaveBeenCalled();
      expect(mockDrawPath).not.toHaveBeenCalled();
      expect(view.queryByTestId('city-plates', inside)).toBeNull();
    });
  });

  describe.each(['light', 'dark'] as const)('gold in the %s theme', (scheme) => {
    beforeEach(() => mockSetColor.mockClear());

    const { accent, hud } = palette.dark;
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const draw = (extra: Partial<MapCanvasProps>) =>
      measure(
        render(
          <ThemeScope value={scheme}>
            <MapCanvas {...props} {...extra} />
          </ThemeScope>,
        ),
      );
    const colors = () => mockSetColor.mock.calls.map(([color]) => color as string);

    it('draws the player city in the dark palette, fill and edge', () => {
      draw({ cities: CITIES });
      expect(colors().slice(-2)).toEqual([accent.gold, hud.panel]);
      expect(colors()).not.toContain(palette.light.accent.gold);
    });

    it('leaves the other cities on the theme', () => {
      draw({ cities: [{ x: 23, y: 18, is_player_city: false }] });
      expect(colors().slice(-2)).toEqual([palette[scheme].text.primary, palette[scheme].hud.panel]);
    });

    it('draws the selection apart from the castle: veil under it, frame over it', () => {
      mockDrawPath.mockClear();
      draw({ cities: CITIES, selectedX: 24, selectedY: 18 });
      const { pale, dark } = mapInks({ name: scheme, color: palette[scheme] });
      expect(mockDrawPath.mock.calls.map(([color]) => color as string).slice(-6)).toEqual([
        pale,
        hud.panel,
        accent.gold,
        hud.panel,
        dark,
        pale,
      ]);
    });
  });

  // 25 tiles of 44pt each way, from (12, 6) to (36, 30).
  it.each([
    ['first', 12, 6],
    ['last', 36, 30],
  ])('keeps the frame of a tile in the %s column and row inside the map', (_edge, x, y) => {
    mockDrawPath.mockClear();
    measure(
      render(
        <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} selectedX={x} selectedY={y} />,
      ),
    );
    const points = mockDrawPath.mock.lastCall![1] as [number, number][];
    expect(points).toHaveLength(12);
    // Half of the dark edge, which is 5.28pt wide on a 44pt tile.
    const reach = 2.64;
    for (const at of points.flat()) {
      expect(at).toBeGreaterThanOrEqual(reach - 0.001);
      expect(at).toBeLessThanOrEqual(25 * 44 - reach + 0.001);
    }
  });

  it('frames a tile away from the edges with the same gap on every side', () => {
    mockDrawPath.mockClear();
    measure(
      render(
        <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} selectedX={22} selectedY={17} />,
      ),
    );
    const points = mockDrawPath.mock.lastCall![1] as [number, number][];
    const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]!)) as [number[], number[]];
    const gap = 44 * 0.14;
    expect(Math.min(...xs)).toBeCloseTo(10 * 44 - gap);
    expect(Math.max(...xs)).toBeCloseTo(11 * 44 + gap);
    expect(Math.min(...ys)).toBeCloseTo(11 * 44 - gap);
    expect(Math.max(...ys)).toBeCloseTo(12 * 44 + gap);
  });

  it('takes its corner controls away while a tile is selected', () => {
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const actions = <View testID="actions" />;
    const view = measure(render(<MapCanvas {...props} actions={actions} />));
    mockUi.pan!({ changeX: 88, changeY: 0 });
    settle();
    expect(view.getByLabelText('world.reset_to_city')).toBeTruthy();
    expect(view.getByTestId('actions')).toBeTruthy();

    view.rerender(<MapCanvas {...props} actions={actions} selectedX={22} selectedY={17} />);
    expect(view.queryByLabelText('world.reset_to_city')).toBeNull();
    expect(view.queryByTestId('actions')).toBeNull();
  });

  describe('the way back to the city', () => {
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const open = () => {
      const view = measure(render(<MapCanvas {...props} />));
      settle();
      return view;
    };
    const isOffered = (view: RenderAPI) => view.queryByLabelText('world.reset_to_city') !== null;

    it('is not offered at home, nor after a nudge', () => {
      const view = open();
      expect(isOffered(view)).toBe(false);
      mockUi.pan!({ changeX: 5, changeY: 5 });
      settle();
      expect(isOffered(view)).toBe(false);
    });

    it('appears after a drag and goes away once used', () => {
      const view = open();
      mockUi.pan!({ changeX: 0, changeY: 60 });
      settle();
      expect(isOffered(view)).toBe(true);

      fireEvent.press(view.getByLabelText('world.reset_to_city'));
      settle();
      expect(mockUi.camera!.value).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(isOffered(view)).toBe(false);
    });

    it('goes away when the player drags the map back by hand', () => {
      const view = open();
      mockUi.pan!({ changeX: 90, changeY: 0 });
      settle();
      expect(isOffered(view)).toBe(true);
      mockUi.pan!({ changeX: -88, changeY: 0 });
      settle();
      expect(isOffered(view)).toBe(false);
    });

    it('appears after a zoom around the city itself', () => {
      const view = open();
      mockUi.pinch!({ scaleChange: 1.3, focalX: 180, focalY: 335 });
      settle();
      expect(isOffered(view)).toBe(true);
    });

    it('tells React once per crossing, not once per frame', () => {
      open();
      mockUi.toReact.mockClear();
      for (let frame = 0; frame < 20; frame++) {
        mockUi.pan!({ changeX: 6, changeY: 0 });
        settle();
      }
      expect(mockUi.toReact.mock.calls).toEqual([[true]]);
    });
  });

  describe('the zoom buttons', () => {
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const open = (extra: Partial<MapCanvasProps> = {}) => {
      const view = measure(render(<MapCanvas {...props} {...extra} />));
      settle();
      return view;
    };
    const press = (view: RenderAPI, label: 'zoom_in' | 'zoom_out') => {
      fireEvent.press(view.getByLabelText(`world.${label}`));
      settle();
    };
    const zoom = () => mockUi.camera!.value.zoom;

    it('reach both limits exactly, in a few steps, and come back through home', () => {
      const view = open();
      const seen: number[] = [];
      for (const label of ['zoom_out', 'zoom_in', 'zoom_in', 'zoom_in', 'zoom_in'] as const) {
        press(view, label);
        seen.push(zoom());
      }
      expect(seen).toEqual([0.75, 1, 1.6, 2.5, 4]);
      for (let step = 0; step < 3; step++) press(view, 'zoom_out');
      expect(mockUi.camera!.value).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(view.queryByLabelText('world.reset_to_city')).toBeNull();
    });

    it('thin the edge of the castle in the closest view, and only there', () => {
      const view = open({ cities: [{ x: 24, y: 18, is_player_city: true }] });
      // The last three paths are the castle: its edge, its fill and its seams. The
      // width is read as each path is drawn, since the edge and the seams share a paint.
      const edge = () => mockDrawPath.mock.calls.at(-3)![2] as number;
      const seen: number[] = [];
      for (let step = 0; step < 4; step++) {
        seen.push(edge());
        press(view, 'zoom_in');
      }
      // 1, 1.6 and 2.5 times a tile of 44pt, and then 4 times.
      expect(seen.slice(0, 3)).toEqual([4.4, 4.4, 4.4]);
      expect(edge()).toBeCloseTo(2.2);
      // That edge no longer covers the ground between the crown and the keep.
      const [color, gap] = mockDrawPath.mock.calls.at(-4)! as [string, [number, number][]];
      expect(color).toBe(palette.dark.hud.panel);
      expect(gap).toHaveLength(4);
    });

    it('zoom around the centre of the screen, in the short time of the theme', () => {
      const view = open();
      mockUi.pan!({ changeX: 44, changeY: -44 });
      const { x, y } = mockUi.camera!.value;
      press(view, 'zoom_in');
      expect(mockUi.camera!.value.x).toBeCloseTo(x);
      expect(mockUi.camera!.value.y).toBeCloseTo(y);
      // Nothing overrides the system's setting for less motion.
      expect(mockUi.durations).toEqual([{ duration: 200 }]);
    });

    it('add up from where the animation is going', () => {
      const view = open();
      mockUi.holdsAnimations = true;
      press(view, 'zoom_in');
      expect(zoom()).toBeCloseTo(1.3);
      press(view, 'zoom_in');
      expect(mockUi.flight!.end.zoom).toBe(2.5);
      press(view, 'zoom_out');
      expect(mockUi.flight!.end.zoom).toBe(1.6);
      land();
      press(view, 'zoom_in');
      expect(mockUi.flight!.end.zoom).toBe(2.5);
    });

    it.each([
      ['pinch', () => mockUi.pinch!({ scaleChange: 1, focalX: 180, focalY: 335 })],
      ['drag', () => mockUi.pan!({ changeX: 10, changeY: 0 })],
    ])('give way at once to a %s, and step from where it left the map', (_name, gesture) => {
      const view = open();
      mockUi.holdsAnimations = true;
      press(view, 'zoom_in');
      press(view, 'zoom_in');
      const onTheWay = zoom();
      gesture();
      expect(zoom()).toBe(onTheWay);
      press(view, 'zoom_out');
      expect(mockUi.flight!.end.zoom).toBe(1.6);
      expect(onTheWay).toBeGreaterThan(1.6 * 1.1);
    });

    it('keep their destination when new terrain or a sheet moves the limits on the way', () => {
      const view = open();
      mockUi.holdsAnimations = true;
      press(view, 'zoom_in');
      const { flight } = mockUi;
      view.rerender(<MapCanvas {...props} tiles={tilesAround(24, 18, 14)} />);
      expect(mockUi.flight).toBe(flight);

      view.rerender(<MapCanvas {...props} selectedX={24} selectedY={21} coveredBottom={300} />);
      expect(mockUi.flight).not.toBe(flight);
      expect(mockUi.flight!.end.zoom).toBe(1.6);
      expect(mockUi.flight!.end.y).toBeGreaterThan(0);
    });

    it('do not hold back the return to the city', () => {
      const view = open();
      mockUi.holdsAnimations = true;
      press(view, 'zoom_in');
      act(() => useCameraStore.getState().resetTo(24, 18));
      settle();
      expect(mockUi.camera!.value).toEqual({ x: 0, y: 0, zoom: 1 });
      press(view, 'zoom_in');
      expect(mockUi.flight!.end.zoom).toBe(1.6);
    });

    it('are off at their limit, also after a pinch, telling React once per crossing', () => {
      const view = open();
      const isOff = () =>
        (['zoom_in', 'zoom_out'] as const).map(
          (label) => view.getByLabelText(`world.${label}`).props['accessibilityState'].disabled,
        );
      expect(isOff()).toEqual([false, false]);

      mockUi.toReact.mockClear();
      for (let frame = 0; frame < 40; frame++) {
        mockUi.pinch!({ scaleChange: 1.05, focalX: 180, focalY: 335 });
        settle();
      }
      expect(isOff()).toEqual([true, false]);
      expect(mockUi.toReact.mock.calls.filter(([value]) => value === 'max')).toHaveLength(1);
      // Left home, crossed into the near tier, reached the limit.
      expect(mockUi.toReact).toHaveBeenCalledTimes(3);
      press(view, 'zoom_in');
      expect(zoom()).toBe(4);

      mockUi.pinch!({ scaleChange: 0.1, focalX: 180, focalY: 335 });
      settle();
      expect(isOff()).toEqual([false, true]);
    });

    it('are named buttons of a full touch target, with a fill that stops the touch', () => {
      const onTilePress = jest.fn();
      const view = open({ onTilePress });
      for (const label of ['zoom_in', 'zoom_out'] as const) {
        const button = view.getByRole('button', { name: `world.${label}` });
        expect(button).toHaveStyle({
          minWidth: MIN_TOUCH_TARGET,
          minHeight: MIN_TOUCH_TARGET,
          backgroundColor: palette.light.hud.panel,
        });
        press(view, label);
      }
      // Off, it still has a fill, and another one.
      press(view, 'zoom_out');
      expect(view.getByTestId('map-zoom-out')).toHaveStyle({
        backgroundColor: palette.light.bg.sunken,
      });
      const iconColor = (id: string) =>
        view.getByTestId(id).findByType(MaterialCommunityIcons).props['color'] as string;
      expect(iconColor('map-zoom-out')).toBe(palette.light.text.secondary);
      expect(iconColor('map-zoom-in')).toBe(palette.light.text.primary);
      expect(onTilePress).not.toHaveBeenCalled();
      expect(useCameraStore.getState().selectedX).toBeNull();
    });

    it('go away while a tile is selected', () => {
      const view = open({ selectedX: 22, selectedY: 17 });
      expect(view.queryByLabelText('world.zoom_in')).toBeNull();
      expect(view.queryByLabelText('world.zoom_out')).toBeNull();
    });
  });

  describe('the camera with a tile selected', () => {
    const props = { tiles: TILES, bounds: HOME, playerX: 24, playerY: 18 };
    const SHEET = 254;
    // By the left edge of the frame, and under where the sheet opens.
    const BY_THE_EDGE = { selectedX: 21, selectedY: 20 };
    const open = () => {
      const view = measure(render(<MapCanvas {...props} />));
      settle();
      return view;
    };
    const show = (view: RenderAPI, extra: Partial<MapCanvasProps> = {}) => {
      view.rerender(<MapCanvas {...props} {...extra} />);
      settle();
    };
    const camera = () => mockUi.camera!.value;
    /** The selected tile and its frame, 0.2 of a tile wide, in points of the frame of the map. */
    const framed = (x: number, y: number) => {
      const left = FRAME.width / 2 + (x - 24 - 0.5 - camera().x) * 44;
      const top = FRAME.height / 2 + (y - 18 - 0.5 - camera().y) * 44;
      return { left: left - 8.8, right: left + 52.8, top: top - 8.8, bottom: top + 52.8 };
    };

    it('waits for the height of the sheet', () => {
      const view = open();
      show(view, { ...BY_THE_EDGE, coveredBottom: 0 });
      expect(camera()).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(mockUi.durations).toEqual([]);
    });

    it('moves once when the height arrives, to a tile of room at the side and two above the sheet', () => {
      const view = open();
      show(view, { ...BY_THE_EDGE, coveredBottom: 0 });
      show(view, { ...BY_THE_EDGE, coveredBottom: SHEET });
      expect(framed(21, 20).left).toBeCloseTo(44);
      expect(framed(21, 20).bottom).toBeCloseTo(FRAME.height - SHEET - 2 * 44);
      expect(camera().zoom).toBe(1);

      show(view, { ...BY_THE_EDGE, coveredBottom: SHEET });
      expect(mockUi.durations).toEqual([{ duration: 200 }]);
    });

    it('stays put for a tile that already has that room', () => {
      const view = open();
      show(view, { selectedX: 24, selectedY: 16, coveredBottom: 0 });
      show(view, { selectedX: 24, selectedY: 16, coveredBottom: SHEET });
      expect(camera()).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(mockUi.durations).toEqual([]);
    });

    it.each([
      ['lifts a city the sheet would cut', true, 0.5],
      ['does not move for one that loads with the sheet already open', false, 0],
    ])('%s', (_what, isKnown, y) => {
      // Half of row 19 is under the sheet.
      const at = { selectedX: 24, selectedY: 16, coveredBottom: FRAME.height / 2 - 44 };
      const cities = [{ x: 23, y: 19 }] as unknown as NonNullable<MapCanvasProps['cities']>;
      const view = open();
      show(view, { ...at, cities: isKnown ? cities : [] });
      show(view, { ...at, cities });
      expect(camera().y).toBeCloseTo(y);
    });

    it('does not go back home when the sheet closes', () => {
      const view = open();
      show(view, { ...BY_THE_EDGE, coveredBottom: SHEET });
      const revealed = camera();
      expect(revealed).not.toEqual({ x: 0, y: 0, zoom: 1 });
      mockUi.durations = [];

      show(view, { selectedX: null, selectedY: null, coveredBottom: 0 });
      expect(camera()).toBe(revealed);
      expect(mockUi.durations).toEqual([]);
      expect(view.getByLabelText('world.reset_to_city')).toBeTruthy();
    });

    it('goes on from there to another tile, and never back when the new sheet is shorter', () => {
      const view = open();
      show(view, { ...BY_THE_EDGE, coveredBottom: SHEET });
      const { y } = camera();
      mockUi.durations = [];

      // Now by the right edge, and clear of the top.
      show(view, { selectedX: 26, selectedY: 16, coveredBottom: SHEET });
      expect(framed(26, 16).right).toBeCloseTo(FRAME.width - 44);
      expect(camera().y).toBeCloseTo(y);
      expect(mockUi.durations).toHaveLength(1);

      const second = camera();
      show(view, { selectedX: 26, selectedY: 16, coveredBottom: SHEET - 60 });
      expect(camera()).toBe(second);
      expect(mockUi.durations).toHaveLength(1);
    });

    it('takes a second tile from where the first was being taken', () => {
      const view = open();
      mockUi.holdsAnimations = true;
      show(view, { ...BY_THE_EDGE, coveredBottom: SHEET });
      const first = mockUi.flight!.end;
      expect(camera()).not.toEqual(first);

      show(view, { selectedX: 21, selectedY: 21, coveredBottom: SHEET });
      expect(mockUi.flight!.end.x).toBeCloseTo(first.x);
      expect(mockUi.flight!.end.y).toBeCloseTo(first.y + 1);
      land();
      expect(framed(21, 21).bottom).toBeCloseTo(FRAME.height - SHEET - 2 * 44);
    });
  });

  // As far as the zoom buttons are tall.
  it.each([
    ['a phone', PHONE, 14, 88],
    ['a phone on its side', { ...PHONE, width: 915, height: 412 }, 14, 88],
    ['a tablet', TABLET, 18, 88],
  ])('sizes the way back and the room past the top edge for %s', (_name, window, size, room) => {
    mockWindow = window;
    const view = measure(
      render(<MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} />),
    );
    settle();
    mockUi.pan!({ changeX: 0, changeY: 5000 });
    settle();

    expect(view.getByText('world.reset_to_city')).toHaveStyle({ fontSize: size });
    // The first row is 12 tiles of 44pt above the city's own.
    const firstRow = FRAME.height / 2 - (12.5 + mockUi.camera!.value.y) * 44;
    expect(firstRow).toBeCloseTo(room);
  });

  it('exposes exactly one Skia Canvas', () => {
    const { getAllByTestId } = measure(render(
      <MapCanvas
        tiles={[]}
        bounds={{ minX: -1, maxX: 1, minY: -1, maxY: 1 }}
        playerX={0}
        playerY={0}
      />,
    ));
    expect(getAllByTestId('skia-canvas')).toHaveLength(1);
  });

  it('reset control has a minimum 44pt target', () => {
    const { getByLabelText } = measure(render(
      <MapCanvas
        tiles={[]}
        bounds={{ minX: -1, maxX: 1, minY: -1, maxY: 1 }}
        playerX={0}
        playerY={0}
      />,
    ));
    mockUi.pinch!({ scaleChange: 2, focalX: 180, focalY: 335 });
    settle();

    // The pressable has the accessibility label
    const pressable = getByLabelText('world.reset_to_city');
    const style = pressable.props['style'];
    const flattenedStyle = Array.isArray(style)
      ? Object.assign({}, ...style.flat(Infinity))
      : style;

    expect(flattenedStyle.minWidth).toBe(MIN_TOUCH_TARGET);
    expect(flattenedStyle.minHeight).toBe(MIN_TOUCH_TARGET);
  });

  it('updates camera state using isolated shared values rather than React state', () => {
    const useStateSpy = jest.spyOn(React, 'useState');
    measure(render(
      <MapCanvas
        tiles={[]}
        bounds={{ minX: -1, maxX: 1, minY: -1, maxY: 1 }}
        playerX={0}
        playerY={0}
      />,
    ));

    // Check that we are not using useState for zooming or panning
    // Since useTheme, useTranslation might use useState, we just ensure none of them are numeric values that look like camera coordinates
    const stateValues = useStateSpy.mock.calls.map((call: unknown[]) => call[0]);
    expect(stateValues).not.toContainEqual(1); // Default zoom
    expect(stateValues).not.toContainEqual(0); // Default translateX/Y

    useStateSpy.mockRestore();
  });
});
