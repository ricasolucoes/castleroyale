/** First and last row with something drawn on it, as shares of the art's height. */
export type ArtBounds = readonly [top: number, base: number];

/**
 * How much of each file in `buildingAssets.ts` is air above the building, by
 * code and then by level, from 1. Measured on the PNGs: the first and the last
 * row with a pixel of alpha over 40 of 255, the top rounded down and the base
 * up to a thousandth. An art with its own background has no air: `[0, 1]`.
 *
 * `city-building-art.test.ts` reads the files again and fails if one was redrawn.
 */
export const BUILDING_ART_BOUNDS: Record<string, readonly ArtBounds[]> = {
  palace: [[0, 1], [0, 1], [0, 1]],
  farm: [[0, 1], [0, 1], [0, 1]],
  lumber_mill: [[0, 1], [0, 1], [0, 1]],
  quarry: [[0, 1], [0, 1], [0, 1]],
  warehouse: [[0, 1], [0, 1], [0, 1]],
  barracks: [[0.173, 0.831], [0.148, 0.833], [0.015, 0.936]],
  archery_range: [[0.315, 0.923], [0.092, 0.956], [0, 1]],
  stable: [[0.089, 0.915], [0.044, 1], [0, 1]],
  siege_workshop: [[0.265, 0.898], [0.109, 0.933], [0, 1]],
  academy: [[0.128, 0.936], [0.009, 1], [0, 1]],
  embassy: [[0.281, 0.897], [0.095, 0.945], [0, 1]],
  marketplace: [[0.301, 0.833], [0.092, 0.844], [0.038, 0.886]],
  hospital: [[0.229, 0.872], [0.122, 0.911], [0, 0.977]],
  walls: [[0.232, 0.817], [0.18, 0.835], [0.031, 0.897]],
  watchtower: [[0.241, 0.925], [0.035, 0.936], [0.019, 0.967]],
  iron_mine: [[0.233, 0.962], [0.04, 0.958], [0, 1]],
  treasury: [[0.156, 0.907], [0.063, 0.951], [0, 1]],
  tavern: [[0.237, 0.811], [0.165, 0.867], [0.02, 0.947]],
};

/** An art nobody measured is taken as having no air, so it is never moved. */
export function getBuildingArtBounds(code: string, level: number): ArtBounds {
  return BUILDING_ART_BOUNDS[code]?.[level - 1] ?? [0, 1];
}
