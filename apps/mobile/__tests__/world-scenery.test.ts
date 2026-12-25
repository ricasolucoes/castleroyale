import type { WorldTile } from '@castleroyale/contracts';

import sprites from '../assets/map/map_sprites.json';
import { homeCamera, tileAtPoint, type MapView } from '../src/features/world/rendering/camera';
import {
  buildScenery,
  CASTLE_DROP,
  spriteRect,
  type Placement,
  type Sprite,
  type SpriteName,
} from '../src/features/world/rendering/scenery';

const BOUNDS = { minX: 10, maxX: 14, minY: 20, maxY: 24 };

/** Five rows of five: `~` river, `=` road, `f` forest, `h` hills, `m` mountains, `.` plains. */
function land(...rows: string[]): WorldTile[] {
  const terrains: Record<string, WorldTile['terrain']> = {
    '~': 'river',
    '=': 'road',
    f: 'forest',
    h: 'hills',
    m: 'mountains',
    '.': 'plains',
  };
  return rows.flatMap((row, down) =>
    [...row].map((letter, right) => ({
      id: `${right}:${down}`,
      region_id: 'r',
      x: BOUNDS.minX + right,
      y: BOUNDS.minY + down,
      terrain: terrains[letter]!,
    })),
  );
}

const PLAINS = land('.....', '.....', '.....', '.....', '.....');
const build = (tiles: WorldTile[], cities: Parameters<typeof buildScenery>[0]['cities'] = []) =>
  buildScenery({ tiles, cities, bounds: BOUNDS });
const only = (placements: Placement[], start: string) =>
  placements.filter(({ sprite }) => sprite.startsWith(start));

describe('the scenery of the map', () => {
  it('is the same however the tiles arrive', () => {
    const tiles = land('ffhh.', 'mm.=~', '..f=~', 'h.m=.', '~~~=~');
    const sorted = ({ ground, standing }: ReturnType<typeof build>) =>
      [...ground, ...standing].map((placement) => JSON.stringify(placement)).sort();
    expect(sorted(build([...tiles].reverse()))).toEqual(sorted(build(tiles)));
  });

  it('keeps a place as it is when more map is loaded around it', () => {
    const tiles = land('fffff', 'fffff', 'fffff', 'fffff', 'fffff');
    const wider = { minX: 8, maxX: 14, minY: 19, maxY: 24 };
    const small = build(tiles).standing;
    const large = buildScenery({ tiles, cities: [], bounds: wider }).standing;
    small.forEach(({ sprite, x, y }, index) => {
      expect(large[index]!.sprite).toBe(sprite);
      expect(large[index]!.x).toBeCloseTo(x + 2);
      expect(large[index]!.y).toBeCloseTo(y + 1);
    });
  });

  it('puts each terrain that has height on its own tile', () => {
    const { ground, standing } = build(land('f....', '..h..', '....m', '.....', '.....'));
    for (const [name, x, y] of [
      ['forest', 0.5, 0.5],
      ['hills', 2.5, 1.5],
      ['mountains', 4.5, 2.5],
    ] as const) {
      expect(only(ground, `patch_${name}`)).toEqual([{ sprite: `patch_${name}`, x, y }]);
      const [stands, ...others] = only(standing, name);
      expect(others).toHaveLength(0);
      expect(Math.abs(stands!.x - x)).toBeLessThan(0.25);
      expect(Math.abs(stands!.y - y)).toBeLessThan(0.25);
    }
  });

  it('draws from the back to the front', () => {
    const { standing } = build(
      land('fffff', 'mmmmm', 'hhhhh', 'fffff', 'mmmmm'),
      [{ x: 12, y: 22, is_player_city: true }],
    );
    const feet = standing.map(({ y }) => y);
    expect(feet).toEqual([...feet].sort((a, b) => a - b));
  });

  it('tells the player, an ally and anyone else apart, and clears the ground under them', () => {
    const { standing } = build(land('fffff', 'fffff', 'fffff', 'fffff', 'fffff'), [
      { x: 10, y: 20, is_player_city: true, alliance_tag: 'AURORA' },
      { x: 12, y: 22, is_player_city: false, alliance_tag: 'AURORA' },
      { x: 14, y: 24, is_player_city: false, alliance_tag: 'LOBO' },
      { x: 40, y: 40, is_player_city: false },
    ]);
    expect(only(standing, 'castle')).toEqual([
      { sprite: 'castle_player', x: 0.5, y: expect.closeTo(0.5 + CASTLE_DROP) },
      { sprite: 'castle_ally', x: 2.5, y: expect.closeTo(2.5 + CASTLE_DROP) },
      { sprite: 'castle_other', x: 4.5, y: expect.closeTo(4.5 + CASTLE_DROP) },
    ]);
    expect(only(standing, 'forest')).toHaveLength(22);
  });

  it('joins a river across tiles, corners and the road that cuts it', () => {
    const at = (rows: string[]) =>
      only(build(land(...rows)).ground, 'water').map(({ x, y }) => [x, y]);
    expect(at(['~~...', '.....', '.....', '.....', '.....'])).toEqual([
      [0.5, 0.5],
      [1, 0.5],
      [1.5, 0.5],
    ]);
    expect(at(['~....', '.~...', '.....', '.....', '.....'])).toContainEqual([1, 1]);
    // The road between two banks lies over the water. One that only ends at a river does not.
    expect(at(['~=~..', '.....', '.....', '.....', '.....'])).toContainEqual([1.5, 0.5]);
    expect(at(['~=...', '.....', '.....', '.....', '.....'])).toEqual([[0.5, 0.5]]);
  });

  it('meets the next tile of road in the middle of the edge', () => {
    const road = only(build(land('.=...', '.=...', '.....', '.....', '.....')).ground, 'road');
    const onEdge = road.filter(({ y }) => Math.abs(y - 1) < 0.001);
    expect(onEdge).toHaveLength(2);
    expect(onEdge[0]!.x).toBeCloseTo(onEdge[1]!.x);
    expect(Math.abs(onEdge[0]!.x - 1.5)).toBeLessThan(0.2);
  });

  it('fills a wide river, with no bank where four of its tiles meet', () => {
    const { ground } = build(land('.....', '.~~..', '.~~..', '.....', '.....'));
    expect(only(ground, 'water').map(({ x, y }) => [x, y])).toContainEqual([2, 2]);
  });

  describe('where the road crosses the river', () => {
    const bridges = (...rows: string[]) =>
      only(build(land(...rows)).standing, 'bridge').map(({ sprite, x, y }) => [sprite, x, y]);
    const turned = (rows: string[]) => rows.map((_, x) => rows.map((row) => row[x]).join(''));

    it('puts one bridge in the middle of the tile, along the road', () => {
      const rows = ['..=..', '..=..', '~~=~~', '..=..', '..=..'];
      expect(bridges(...rows)).toEqual([['bridge_ns', 2.5, 2.5]]);
      expect(bridges(...turned(rows))).toEqual([['bridge_we', 2.5, 2.5]]);
    });

    it('makes one long bridge of tiles that follow each other', () => {
      const two = ['..=..', '~~=~~', '~~=~~', '..=..', '..=..'];
      expect(bridges(...two)).toEqual([
        ['bridge_ns_first', 2.5, 1.5],
        ['bridge_ns_last', 2.5, 2.5],
      ]);
      const three = ['..=..', '~~=~~', '~~=~~', '~~=~~', '..=..'];
      expect(bridges(...turned(three))).toEqual([
        ['bridge_we_first', 1.5, 2.5],
        ['bridge_we_middle', 2.5, 2.5],
        ['bridge_we_last', 3.5, 2.5],
      ]);
    });

    it('joins a river that reaches the road at one tile and leaves it at the next', () => {
      const rows = ['..=..', '~~=..', '..=~~', '..=..', '..=..'];
      expect(bridges(...rows)).toEqual([
        ['bridge_ns_first', 2.5, 1.5],
        ['bridge_ns_last', 2.5, 2.5],
      ]);
      expect(bridges(...turned(rows)).map(([sprite]) => sprite)).toEqual([
        'bridge_we_first',
        'bridge_we_last',
      ]);
      const water = only(build(land(...rows)).ground, 'water').map(({ x, y }) => [x, y]);
      for (const point of [[2, 1.5], [2.5, 2], [3, 2.5]]) expect(water).toContainEqual(point);
    });

    it('takes a river that goes on by the corners as a crossing of one tile', () => {
      expect(bridges('~.=..', '~~=..', '.~=~~', '..=.~', '..=.~')).toEqual([['bridge_ns', 2.5, 2.5]]);
    });

    it('has no bridge where the river only touches the road, or runs along it', () => {
      expect(bridges('..=..', '..=..', '~~=..', '..=..', '..=..')).toEqual([]);
      expect(bridges('.~=..', '.~=..', '.~=..', '.~=..', '.~=..')).toEqual([]);
      expect(bridges('..~..', '.=~..', '.=~..', '.=~..', '..~..')).toEqual([]);
      expect(bridges('~~~~~', '~~~~~', '.....', '=====', '.....')).toEqual([]);
    });

    it('needs both banks on the loaded map', () => {
      expect(bridges('=~...', '=~...', '=~...', '=~...', '=~...')).toEqual([]);
      expect(bridges('~=~..', '.=...', '.=...', '.=...', '.=...')).toEqual([['bridge_ns', 1.5, 0.5]]);
    });

    it('meets the road at both ends and lays no earth on the water', () => {
      const rows = ['..=..', '..=..', '~~=~~', '..=..', '..=..'];
      const road = only(build(land(...rows)).ground, 'road');
      for (const end of [2, 3]) {
        const there = road.filter(({ y }) => Math.abs(y - end) < 0.001);
        expect(there).toHaveLength(1);
        expect(there[0]!.x).toBeCloseTo(2.5);
      }
      expect(road.filter(({ y }) => y > 2.001 && y < 2.999)).toHaveLength(0);
      const across = only(build(land(...turned(rows))).ground, 'road');
      expect(across.filter(({ x }) => x > 2.001 && x < 2.999)).toHaveLength(0);
    });

    it('stands behind the castle in front of it and before the one behind', () => {
      const tiles = land('..=..', '..=..', '~~=~~', '..=..', '..=..');
      const { standing } = build(tiles, [
        { x: 12, y: 21, is_player_city: true },
        { x: 11, y: 23, is_player_city: false },
      ]);
      expect(
        standing.map(({ sprite }) => sprite).filter((sprite) => /castle|bridge/.test(sprite)),
      ).toEqual(['castle_player', 'bridge_ns', 'castle_other']);
    });

    it('looks the same when more map is loaded around it', () => {
      const tiles = land('..=..', '~~=~~', '~~=~~', '..=..', '..=..');
      const wider = { minX: 8, maxX: 14, minY: 19, maxY: 24 };
      const large = only(buildScenery({ tiles, cities: [], bounds: wider }).standing, 'bridge');
      expect(large.map(({ sprite, x, y }) => [sprite, x - 2, y - 1])).toEqual(
        bridges('..=..', '~~=~~', '~~=~~', '..=..', '..=..'),
      );
    });
  });

  it('leaves most of the plains bare', () => {
    const { ground, standing } = build(PLAINS);
    expect(ground).toHaveLength(0);
    expect(standing.length).toBeLessThan(PLAINS.length / 2);
  });
});

describe('the pictures of the map', () => {
  const all = Object.entries(sprites) as [SpriteName, Sprite][];

  it('do not touch each other in the sheet', () => {
    for (const [name, a] of all) {
      for (const [other, b] of all) {
        if (name === other) continue;
        const apart =
          a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y;
        expect([name, other, apart]).toEqual([name, other, true]);
      }
    }
  });

  it('make a bridge reach past its tile at both ends', () => {
    const tall = spriteRect({ sprite: 'bridge_ns', x: 2.5, y: 2.5 }, sprites.bridge_ns);
    expect(tall.y).toBeLessThan(2);
    expect(tall.y + tall.height).toBeGreaterThan(3);
    const long = spriteRect({ sprite: 'bridge_we', x: 2.5, y: 2.5 }, sprites.bridge_we);
    expect(long.x).toBeLessThan(2);
    expect(long.x + long.width).toBeGreaterThan(3);
  });

  it('put a castle over its own tile, larger than it', () => {
    const rect = spriteRect({ sprite: 'castle_other', x: 2.5, y: 2.5 }, sprites.castle_other);
    expect(rect.width).toBeGreaterThan(1.5);
    expect(rect.x + rect.width / 2).toBeCloseTo(2.5);
    expect(rect.y).toBeLessThan(2);
    expect(rect.y + rect.height).toBeGreaterThan(2.5);
  });
});

describe('a touch on the roof of a castle', () => {
  const view: MapView = {
    frame: { width: 500, height: 500 },
    extent: BOUNDS,
    homeX: 12,
    homeY: 22,
    tileSize: 100,
    edgeSlack: 0,
    coveredBottom: 0,
  };
  const touch = (y: number, cities: { x: number; y: number }[], roof?: number) =>
    tileAtPoint(250, y, homeCamera(view), view, cities, 44, roof);

  it('opens the city, and the ground further up opens itself', () => {
    const city = { x: 12, y: 22 };
    expect(touch(170, [city], 0.45)).toEqual(city);
    expect(touch(140, [city], 0.45)).toEqual({ x: 12, y: 21 });
    expect(touch(170, [city])).toEqual({ x: 12, y: 21 });
  });

  it('never takes the touch from the city behind', () => {
    const behind = { x: 12, y: 21 };
    expect(touch(190, [{ x: 12, y: 22 }, behind], 0.45)).toEqual(behind);
  });
});
