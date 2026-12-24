import React from 'react';
import { act, fireEvent, render, type RenderAPI } from '@testing-library/react-native';
import { MapCanvas, type MapCanvasProps } from '../src/features/world/components/MapCanvas';
import { mapInks } from '../src/features/world/rendering/ink';
import { ThemeScope } from '../src/theme';
import { useCameraStore } from '../src/features/world/state/cameraStore';
import type { WorldTile } from '@castleroyale/contracts';
import { MIN_TOUCH_TARGET, palette } from '@castleroyale/tooling/design-tokens';

const mockBeginRecording = jest.fn();
const mockAverageTouches = jest.fn();
const mockSetColor = jest.fn();
/** The colour of every path and its points, in the order they are drawn. */
const mockDrawPath = jest.fn();

jest.mock('@shopify/react-native-skia', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const makePaint = () => {
    const paint = { color: '', ...unusedSetters };
    return {
      ...paint,
      setColor(color: string) {
        mockSetColor(color);
        this.color = color;
      },
    };
  };
  const unusedSetters = {
    setAlphaf: jest.fn(),
    setStyle: jest.fn(),
    setStrokeWidth: jest.fn(),
    setStrokeCap: jest.fn(),
  };
  const makeRecordingCanvas = () => ({
    drawPath: (path: { points: [number, number][] }, paint: { color: string }) =>
      mockDrawPath(paint.color, path.points),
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
    Skia: {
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

jest.mock('react-native-gesture-handler', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    GestureDetector: (props: any) => <View testID="gesture-detector" {...props} />,
    Gesture: {
      Pan: () => ({
        averageTouches: mockAverageTouches.mockReturnThis(),
        onChange: jest.fn().mockReturnThis(),
      }),
      Pinch: () => ({ onChange: jest.fn().mockReturnThis() }),
      Simultaneous: jest.fn(),
    },
  };
});

jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactMock = require('react');
  return {
    __esModule: true,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useSharedValue: (init: any) => ReactMock.useRef({ value: init }).current,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useDerivedValue: (read: any) => ({ value: read() }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    withTiming: (value: any) => value,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useAnimatedReaction: jest.fn((_prepare: any, _react: any) => undefined),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    runOnJS: jest.fn((fn: any) => fn),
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
    mockBeginRecording.mockClear();
    useCameraStore.getState().clearSelection();
  });

  it('draws nothing tappable before its frame is measured', () => {
    const view = render(
      <MapCanvas tiles={TILES} bounds={HOME} playerX={24} playerY={18} cities={CITIES} />,
    );
    expect(view.queryByTestId('skia-canvas')).toBeNull();
    expect(measure(view).getByTestId('skia-canvas')).toBeTruthy();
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
    const view = measure(render(<MapCanvas {...props} />));
    expect(view.getByLabelText('world.reset_to_city')).toBeTruthy();

    view.rerender(<MapCanvas {...props} selectedX={22} selectedY={17} />);
    expect(view.queryByLabelText('world.reset_to_city')).toBeNull();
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
