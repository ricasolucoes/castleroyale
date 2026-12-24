import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BUILDING_ART_BOUNDS, getBuildingArtBounds } from '../src/features/city/buildingArtBounds';
import { getBuildingAsset } from '../src/features/city/buildingAssets';

const FEATURE = join(__dirname, '../src/features/city');

/** Every `require` of `buildingAssets.ts`: a bundled image does not know its own file here. */
const arts = [
  ...readFileSync(join(FEATURE, 'buildingAssets.ts'), 'utf8').matchAll(
    /^ {2}(\w+): \{([\s\S]*?)^ {2}\},/gm,
  ),
].flatMap(([, code, levels]) =>
  [...levels!.matchAll(/(\d+): require\('([^']+)'\)/g)].map(
    ([, level, file]) => [code!, Number(level), file!] as const,
  ),
);

/**
 * The rule written over the table. In a Node of its own: inside Jest the same
 * decoding takes twenty times longer. `pngjs` comes with Expo, which reads the
 * app icon with it.
 */
const MEASURE = `
  const { readFileSync } = require('node:fs');
  const { PNG } = require('pngjs');
  const bounds = process.argv.slice(1).map((file) => {
    const { width, height, data } = PNG.sync.read(readFileSync(file));
    const isDrawn = (row) => {
      for (let x = 0; x < width; x += 1) if (data[(row * width + x) * 4 + 3] > 40) return true;
      return false;
    };
    let top = 0;
    while (top < height && !isDrawn(top)) top += 1;
    let base = height;
    while (base > top && !isDrawn(base - 1)) base -= 1;
    return [top / height, base / height];
  });
  console.log(JSON.stringify(bounds));
`;

describe('building art bounds', () => {
  it('has one entry for each art, and none to spare', () => {
    expect(arts.length).toBeGreaterThan(0);
    for (const [code, level] of arts) {
      expect(getBuildingAsset(code, level)).not.toBeNull();
      expect(BUILDING_ART_BOUNDS[code]?.[level - 1]).toBeDefined();
    }
    expect(Object.values(BUILDING_ART_BOUNDS).flat()).toHaveLength(arts.length);
  });

  it('matches the files', () => {
    const files = arts.map(([, , file]) => join(FEATURE, file));
    const measured = JSON.parse(
      execFileSync(process.execPath, ['-e', MEASURE, ...files], { cwd: __dirname, encoding: 'utf8' }),
    ) as [number, number][];
    expect(measured).toHaveLength(arts.length);
    const redrawn = arts.filter(([code, level], index) => {
      const bounds = getBuildingArtBounds(code, level);
      // A hundredth of the art is 2pt on the largest plot, inside the margin left to it.
      return bounds.some((share, side) => Math.abs(share - measured[index]![side]!) > 0.01);
    });
    expect(redrawn).toEqual([]);
  }, 30_000);

  it('gives no air to an art nobody measured', () => {
    expect(getBuildingArtBounds('unknown', 1)).toEqual([0, 1]);
    expect(getBuildingArtBounds('barracks', 99)).toEqual([0, 1]);
  });
});
