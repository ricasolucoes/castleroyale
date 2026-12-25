import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getBuildingAsset } from '../src/features/city/buildingAssets';
import { LOT, WALL_RATIO } from '../src/features/city/rendering/grid';

const FEATURE = join(__dirname, '../src/features/city');
const CITY = join(__dirname, '../assets/city');

/** Every `require` of `buildingAssets.ts`: a bundled image does not know its own file here. */
const arts = [
  ...readFileSync(join(FEATURE, 'buildingAssets.ts'), 'utf8').matchAll(
    /^ {2}(\w+): \{([\s\S]*?)^ {2}\},/gm,
  ),
].flatMap(([, code, levels]) =>
  [...levels!.matchAll(/(\d+): require\('([^']+)'\)/g)].map(
    ([, level, file]) => [code!, Number(level), join(FEATURE, file!)] as const,
  ),
);

/**
 * Size of each file, and the last row and the sides of what is solid in it, as
 * shares. In a Node of its own: inside Jest the same decoding takes twenty times
 * longer. `pngjs` comes with Expo, which reads the app icon with it.
 */
const MEASURE = `
  const { readFileSync } = require('node:fs');
  const { PNG } = require('pngjs');
  const found = process.argv.slice(1).map((file) => {
    const { width, height, data } = PNG.sync.read(readFileSync(file));
    let [left, right, base] = [width, 0, 0];
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        if (data[(y * width + x) * 4 + 3] > 150) {
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          base = y + 1;
        }
    return { width, height, cornerAlpha: data[3], left: left / width, right: right / width, base: base / height };
  });
  console.log(JSON.stringify(found));
`;

/** How far the grass around a lot may pass it, as a share of the picture. */
const GRASS = 0.04;

type Measured = {
  width: number;
  height: number;
  cornerAlpha: number;
  left: number;
  right: number;
  base: number;
};

function measure(files: readonly string[]): Measured[] {
  return JSON.parse(
    execFileSync(process.execPath, ['-e', MEASURE, ...files], { cwd: __dirname, encoding: 'utf8' }),
  ) as Measured[];
}

describe('city art', () => {
  it('comes from the folder of the 3D pictures', () => {
    expect(arts).toHaveLength(54);
    for (const [code, level, file] of arts) {
      expect(getBuildingAsset(code, level)).not.toBeNull();
      expect(file.startsWith(join(CITY, 'buildings'))).toBe(true);
    }
  });

  it('shares one transparent square and one lot, which the scene draws by', () => {
    const files = [...arts.map(([, , file]) => file), join(CITY, 'lot_empty.png')];
    const measured = measure(files);
    const strays = files.filter((_, index) => {
      const { width, height, cornerAlpha, left, right, base } = measured[index]!;
      return (
        width !== 512 ||
        height !== 512 ||
        cornerAlpha !== 0 ||
        // The ground of a lot ends in loose grass, a little past its corners and inside its cell.
        left < 0.5 - LOT.halfWidth - GRASS ||
        right > 0.5 + LOT.halfWidth + GRASS ||
        Math.abs((left + right) / 2 - 0.5) > 0.03 ||
        base > LOT.base + GRASS ||
        base < LOT.base - 0.05
      );
    });
    expect(strays).toEqual([]);
  }, 30_000);

  it('knows the shape of the wall, which is drawn as wide as the scene', () => {
    const [wall] = measure([join(CITY, 'city_wall.png')]);
    expect(wall!.height / wall!.width).toBeCloseTo(WALL_RATIO);
    // The stones reach both sides: a gap there would show the ground through the wall.
    expect(wall!.left).toBe(0);
    expect(wall!.right).toBe(1);
  });

  it('has no picture left on the old folder', () => {
    const source = readFileSync(join(FEATURE, 'buildingAssets.ts'), 'utf8');
    expect(source).not.toMatch(/assets\/buildings\//);
  });
});
