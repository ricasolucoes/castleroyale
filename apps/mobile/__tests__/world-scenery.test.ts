import type { WorldTile } from '@castleroyale/contracts';

import sprites from '../assets/map/map_sprites.json';
import { homeCamera, tileAtPoint, type MapView } from '../src/features/world/rendering/camera';
import {
  buildScenery,
  CASTLE_DROP,
  placeNoise,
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
const isTree = ({ sprite }: Placement) => /^(forest|grove|copse|trees)/.test(sprite);
/** The radius of the water in its picture, in tiles. */
const WATER = 0.45;
const isWater = (ground: Placement[], x: number, y: number) =>
  only(ground, 'water').some(
    (stamp) => Math.hypot(stamp.x - x, stamp.y - y) < WATER * (stamp.scale ?? 1),
  );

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
      ['hills', 2.5, 1.5],
      ['mountains', 4.5, 2.5],
    ] as const) {
      const patches = only(ground, `patch_${name}`);
      expect(patches.length).toBeGreaterThan(0);
      for (const patch of patches) {
        expect(Math.max(Math.abs(patch.x - x), Math.abs(patch.y - y))).toBeLessThan(0.55);
      }
      const [stands, ...others] = only(standing, name);
      expect(others).toHaveLength(0);
      expect(Math.abs(stands!.x - x)).toBeLessThan(0.25);
      expect(Math.abs(stands!.y - y)).toBeLessThan(0.25);
    }
  });

  it('fills a lone tile of forest without leaving it', () => {
    for (let right = 1; right < 4; right += 1) {
      const rows = ['.....', '.....', '.....', '.....', '.....'];
      rows[2] = `${'.'.repeat(right)}f${'.'.repeat(4 - right)}`;
      const { ground, standing } = build(land(...rows));
      expect(only(ground, 'patch_forest')).toEqual([{ sprite: 'patch_forest', x: right + 0.5, y: 2.5 }]);
      const grove = only(standing, 'grove');
      expect(grove).toHaveLength(1);
      expect(Math.hypot(grove[0]!.x - right - 0.5, grove[0]!.y - 2.5)).toBeLessThan(0.25);
      for (const { x, y } of only(standing, 'copse')) {
        expect(Math.max(Math.abs(x - right - 0.5), Math.abs(y - 2.5))).toBeLessThan(0.8);
      }
    }
  });

  it('has trees on every tile of forest, and an edge that is not a line', () => {
    const { standing } = build(land('.....', '.fff.', '.fff.', '.fff.', '.....'));
    const trees = standing.filter(isTree);
    for (const x of [1.5, 2.5, 3.5]) {
      for (const y of [1.5, 2.5, 3.5]) {
        expect(trees.some((tree) => Math.hypot(tree.x - x, tree.y - y) < 0.6)).toBe(true);
      }
    }
    const west = [1, 2, 3].map((row) =>
      Math.min(...trees.filter(({ y }) => Math.floor(y) === row).map(({ x }) => x)),
    );
    expect(Math.max(...west) - Math.min(...west)).toBeGreaterThan(0.1);
  });

  it('keeps the trees off the water, the road and the castles', () => {
    const tiles = land('ff~ff', 'ff~~f', 'fff~f', '=====', 'fffff');
    const { ground, standing } = build(tiles, [{ x: 11, y: 21, is_player_city: false }]);
    const trees = standing.filter((placement) => isTree(placement));
    expect(trees.length).toBeGreaterThan(15);
    const castle = only(standing, 'castle')[0]!;
    for (const tree of trees) {
      // The crown, narrower than the picture, which has room for the shadow.
      const crown = tree.sprite.startsWith('grove') ? 0.6 : 0.4;
      for (const up of [0, crown / 2, crown]) {
        const spot = [tree.x, tree.y - up] as const;
        expect(isWater(ground, ...spot)).toBe(false);
        expect(
          only(ground, 'road').some(({ x, y }) => Math.hypot(x - spot[0], y - spot[1]) < 0.12),
        ).toBe(false);
        const covers =
          tree.y > castle.y &&
          Math.abs(spot[0] - castle.x) < 0.5 &&
          spot[1] < castle.y + 0.2;
        expect(covers).toBe(false);
      }
    }
  });

  const isRelief = ({ sprite }: Placement) =>
    /^(range|crag|spur|downs|knoll|hills|mountains)/.test(sprite);

  it.each([
    ['mountains', 'm', /^range/],
    ['hills', 'h', /^downs/],
  ] as const)('raises a block of %s in the middle, out of line and in many sizes', (_, letter, tall) => {
    const row = letter.repeat(5);
    const { standing } = build(land(row, row, row, row, row));
    const relief = standing.filter(isRelief);
    expect(relief.some(({ sprite }) => tall.test(sprite))).toBe(true);
    // Every tile has something to touch.
    for (let x = 0.5; x < 5; x += 1) {
      for (let y = 0.5; y < 5; y += 1) {
        const near = relief.some((one) => Math.abs(one.x - x) < 0.75 && Math.abs(one.y - y) < 0.95);
        expect([x, y, near]).toEqual([x, y, true]);
      }
    }
    expect(new Set(relief.map(({ scale }) => scale)).size).toBeGreaterThan(10);
    const lines = relief.map(({ y }) => y % 1).sort((a, b) => a - b);
    expect(lines.at(-1)! - lines[0]!).toBeGreaterThan(0.7);
  });

  it('keeps the tallest mountains off the edge of a block', () => {
    const { standing } = build(land('.....', '.mmm.', '.mmm.', '.mmm.', '.....'));
    const ranges = only(standing, 'range');
    expect(ranges.length).toBeGreaterThan(0);
    for (const { x, y } of ranges) {
      expect(Math.abs(x - 2.5)).toBeLessThan(0.5);
      expect(y).toBeGreaterThan(2);
    }
  });

  it('keeps hills and mountains off the water, the road and the foot of a castle', () => {
    for (const [a, b] of [['m', 'h'], ['h', 'm']] as const) {
      const rows = ['aa~bb', 'aa~~b', 'aaa~b', '=====', 'aabbb'];
      const tiles = land(...rows.map((row) => row.replaceAll('a', a).replaceAll('b', b)));
      const { ground, standing } = build(tiles, [{ x: 11, y: 21, is_player_city: false }]);
      const castle = only(standing, 'castle')[0]!;
      for (const one of standing.filter(isRelief)) {
        // The body of the smallest pictures, which fit in a tile.
        const up = 0.2 * (one.scale ?? 1);
        for (const spot of [[one.x, one.y], [one.x, one.y - up]] as const) {
          expect(isWater(ground, ...spot)).toBe(false);
          expect(
            only(ground, 'road').some(({ x, y }) => Math.hypot(x - spot[0], y - spot[1]) < 0.12),
          ).toBe(false);
        }
        const covers =
          one.y > castle.y && Math.abs(one.x - castle.x) < 0.5 && one.y - up < castle.y + 0.2;
        expect(covers).toBe(false);
      }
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
    for (const [x, y] of [[0.5, 0.5], [2.5, 2.5], [4.5, 4.5]] as const) {
      const near = standing.filter(isTree).filter((tree) => Math.hypot(tree.x - x, tree.y - y) < 0.4);
      expect(near).toHaveLength(0);
    }
  });

  const SHAPES = {
    straight: ['..~..', '..~..', '..~..', '..~..', '..~..'],
    corner: ['..~..', '..~..', '..~~~', '.....', '.....'],
    'steps by the sides': ['~~...', '.~~..', '..~~.', '...~~', '....~'],
    'steps by the corners': ['~....', '.~...', '..~..', '...~.', '....~'],
    fork: ['.....', '.....', '~~~~~', '..~..', '..~..'],
    wide: ['.....', '~~~~~', '~~~~~', '~~~~~', '.....'],
    lake: ['.....', '.~~..', '.~~..', '.....', '.....'],
  };

  it.each(Object.entries(SHAPES))('keeps the water of a river on its tiles: %s', (_, rows) => {
    const { ground } = build(land(...rows));
    rows.forEach((row, y) =>
      [...row].forEach((letter, x) => {
        // Where each tile is touched to be opened: water on the river, and only there.
        const spots = [0.4, 0.5, 0.6].map((share) => isWater(ground, x + share, y + share));
        expect([x, y, letter === '~' ? spots.includes(true) : !spots.includes(true)]).toEqual([x, y, true]);
      }),
    );
    for (const { x, y, scale } of only(ground, 'water')) {
      expect(scale).toBeGreaterThan(0.65);
      expect(scale).toBeLessThan(1.7);
      const column = Math.min(4, Math.max(0, Math.floor(x)));
      const row = Math.min(4, Math.max(0, Math.floor(y)));
      const beside = [0, -0.25, 0.25].some((dx) =>
        [0, -0.25, 0.25].some((dy) => rows[Math.floor(y + dy)]?.[Math.floor(x + dx)] === '~'),
      );
      expect([x, y, beside || rows[row]![column] === '~']).toEqual([x, y, true]);
    }
  });

  it('winds a straight river, with stamps too close to show', () => {
    const water = only(build(land(...SHAPES.straight)).ground, 'water').sort((a, b) => a.y - b.y);
    const across = water.map(({ x }) => x);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.15);
    const widths = water.map(({ scale = 1 }) => scale);
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(0.1);
    water.slice(1).forEach(({ x, y }, index) => {
      expect(Math.hypot(x - water[index]!.x, y - water[index]!.y)).toBeLessThan(0.25);
    });
    // It runs off both ends of the loaded map.
    expect(water[0]!.y).toBeLessThan(0.15);
    expect(water.at(-1)!.y).toBeGreaterThan(4.85);
  });

  it('passes the water under the road only where both banks have it', () => {
    const wet = (rows: string[], x: number, y: number) => isWater(build(land(...rows)).ground, x, y);
    expect(wet(['.....', '~=~..', '.....', '.....', '.....'], 1.5, 1.5)).toBe(true);
    expect(wet(['.....', '~=...', '.....', '.....', '.....'], 1.5, 1.5)).toBe(false);
  });

  it('connects the gate to adjacent dry roads without crossing a river or a bridge', () => {
    const cities = [{ x: 12, y: 22, is_player_city: true }];
    const roadCount = (tiles: WorldTile[]) =>
      only(build(tiles, cities).ground, 'road').length - only(build(tiles).ground, 'road').length;
    expect(roadCount(land('.=...', '.=...', '.=...', '.=...', '.=...'))).toBeGreaterThan(0);
    expect(roadCount(land('=~...', '=~...', '=~...', '=~...', '=~...'))).toBe(0);
    expect(roadCount(land('.....', '.~...', '==...', '.~...', '.....'))).toBe(0);
  });

  it('meets the next tile of road in the middle of the edge', () => {
    const road = only(build(land('.=...', '.=...', '.....', '.....', '.....')).ground, 'road');
    const onEdge = road.filter(({ y }) => Math.abs(y - 1) < 0.001);
    expect(onEdge).toHaveLength(1);
    for (const side of [-1, 1]) {
      const beside = road.filter(({ y }) => (y - 1) * side > 0.001 && (y - 1) * side < 0.13);
      expect(beside.length).toBeGreaterThan(0);
      for (const { x } of beside) expect(Math.abs(x - onEdge[0]!.x)).toBeLessThan(0.05);
    }
    expect(Math.abs(onEdge[0]!.x - 1.5)).toBeLessThan(0.2);
  });

  it('bends a long road slowly, and rounds its turns', () => {
    const long = { minX: 10, maxX: 40, minY: 20, maxY: 22 };
    const tiles = Array.from({ length: 31 }, (_, right) => ({
      id: `${right}`,
      region_id: 'r',
      x: 10 + right,
      y: 21,
      terrain: 'road' as const,
    }));
    const road = buildScenery({ tiles, cities: [], bounds: long }).ground.sort((a, b) => a.x - b.x);
    const across = road.map(({ y }) => y);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.2);
    const turns = across.filter(
      (y, index) =>
        index > 0 &&
        index < across.length - 1 &&
        (y - across[index - 1]!) * (across[index + 1]! - y) < 0,
    );
    expect(turns.length).toBeLessThan(16);

    const corner = build(land('.=...', '.===.', '.....', '.....', '.....')).ground.filter(
      ({ x, y }) => x < 1.99 && y > 1.01,
    );
    expect(corner.length).toBeGreaterThan(8);
    const headings = corner
      .slice(1)
      .map(({ x, y }, index) => Math.atan2(y - corner[index]!.y, x - corner[index]!.x));
    headings.slice(1).forEach((heading, index) => {
      expect(Math.abs(heading - headings[index]!)).toBeLessThan(0.5);
    });
  });

  it('fills a wide river, with no bank where its tiles meet', () => {
    const { ground } = build(land(...SHAPES.wide));
    for (let x = 0; x <= 5; x += 0.1) {
      for (let y = 1.5; y <= 3.5; y += 0.1) expect([x, y, isWater(ground, x, y)]).toEqual([x, y, true]);
    }
  });

  it('wears the ground of a block of hills away at its edge, never in a line', () => {
    const { ground } = build(land('.....', '.hhh.', '.hhh.', '.hhh.', '.....'));
    /** How far to the north the ground is still solid, in each column. */
    const reach = [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3, 3.3, 3.6, 3.9].map((x) => {
      let y = 2.5;
      const isSolid = ({ x: atX, y: atY, scale = 1 }: Placement) =>
        Math.hypot(atX - x, atY - y) < 0.5 * scale;
      while (only(ground, 'patch').some(isSolid)) y -= 0.02;
      return y;
    });
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.2);
    expect(only(ground, 'patch').some(({ x, y }) => x === 2.5 && y === 2.5)).toBe(true);
  });

  it('gives a long shore coves and points, without taking the next tile', () => {
    const long = { minX: 10, maxX: 29, minY: 20, maxY: 26 };
    const tiles = Array.from({ length: 140 }, (_, index) => ({
      id: `${index}`,
      region_id: 'r',
      x: 10 + (index % 20),
      y: 20 + Math.floor(index / 20),
      terrain: (index < 40 ? 'plains' : 'river') as WorldTile['terrain'],
    }));
    const { ground } = buildScenery({ tiles, cities: [], bounds: long });
    const shore: number[] = [];
    for (let x = 0.5; x < 19.5; x += 0.25) {
      let y = 3.5;
      while (isWater(ground, x, y)) y -= 0.02;
      shore.push(y);
    }
    expect(Math.min(...shore)).toBeGreaterThan(1.65);
    expect(Math.max(...shore)).toBeLessThan(2.5);
    // In any three tiles in a row it comes and goes.
    for (let start = 0; start + 12 < shore.length; start += 1) {
      const span = shore.slice(start, start + 13);
      expect(Math.max(...span) - Math.min(...span)).toBeGreaterThan(0.1);
    }
  });

  it('opens a road where another joins it, and makes a trail of a lone tile', () => {
    const road = (...rows: string[]) => only(build(land(...rows)).ground, 'road');
    const beside = (stamps: Placement[]) =>
      stamps.filter(({ x, y }) => x > 1.7 && x < 2.3 && y > 2.7 && y < 3).length;
    expect(beside(road('.....', '.....', '=====', '..=..', '..=..'))).toBeGreaterThan(
      beside(road('.....', '.....', '..=..', '..=..', '..=..')),
    );
    const trail = road('.....', '.....', '..=..', '.....', '.....');
    const across = trail.map(({ x }) => x);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.6);
    expect(trail.at(-1)!.scale).toBeLessThan(0.5);
  });

  it('leaves no island in a lake of any shape', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const isLake = (x: number, y: number) =>
        Math.hypot(x - 2, y - 2) < 1.6 + 1.4 * placeNoise(x, y, 100 + seed);
      const rows = [0, 1, 2, 3, 4].map((y) =>
        [0, 1, 2, 3, 4].map((x) => (isLake(x, y) ? '~' : '.')).join(''),
      );
      const { ground } = build(land(...rows));
      for (let x = 0.5; x <= 4.5; x += 0.1) {
        for (let y = 0.5; y <= 4.5; y += 0.1) {
          const around = [-0.5, 0.5].flatMap((dx) =>
            [-0.5, 0.5].map((dy) => rows[Math.floor(y + dy)]?.[Math.floor(x + dx)]),
          );
          if (around.some((letter) => letter !== '~')) continue;
          expect([rows, x, y, isWater(ground, x, y)]).toEqual([rows, x, y, true]);
        }
      }
    }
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
      const { ground } = build(land(...rows));
      for (const [x, y] of [[2, 1.5], [2.5, 2], [3, 2.5]] as const) {
        expect(isWater(ground, x, y)).toBe(true);
      }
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

  it('grow from the point where they touch the ground', () => {
    const [one, two] = [1, 2].map((scale) =>
      spriteRect({ sprite: 'copse_a', x: 2, y: 2, scale }, sprites.copse_a),
    );
    expect(two!.width).toBeCloseTo(one!.width * 2);
    expect(2 - two!.y).toBeCloseTo((2 - one!.y) * 2);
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
