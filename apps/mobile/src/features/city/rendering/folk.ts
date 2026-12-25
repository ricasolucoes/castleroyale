/**
 * Where the people of the city walk. Only scenery: nobody stands for a unit or for anything
 * else the server counts.
 */

/**
 * The middle of each street, from its top, as shares of its height: one value every half
 * cell. The same numbers as `rua_a` and `rua_b` in `tools/blender/cidade.py`.
 */
const BENDS = {
  a: [0.5, 0.58, 0.39, 0.54, 0.44, 0.61, 0.42, 0.55, 0.47],
  b: [0.52, 0.41, 0.59, 0.47, 0.56, 0.45, 0.62, 0.4, 0.5],
} as const;

export type StreetKind = keyof typeof BENDS;

/** The middle of the street, `across` cells from the left of the scene. */
export function streetMiddle(kind: StreetKind, across: number): number {
  const bends = BENDS[kind];
  const at = Math.min(bends.length - 1, Math.max(0, across * 2));
  const from = Math.min(bends.length - 2, Math.floor(at));
  const share = (1 - Math.cos(Math.PI * (at - from))) / 2;
  return bends[from]! * (1 - share) + bends[from + 1]! * share;
}

/** One way there and back: from and to, in cells from the left of the scene. */
export type Walk = {
  from: number;
  to: number;
  /** Which of the four people. */
  who: number;
  /** Where on the way there and back they are at first, from 0 to 1. */
  phase: number;
  /** Off the middle of the street, in people. */
  lane: number;
};

const WALKS: readonly (readonly Walk[])[] = [
  [
    { from: 0.15, to: 1.5, who: 0, phase: 0.3, lane: -0.15 },
    { from: 2.3, to: 3.8, who: 1, phase: 0.62, lane: 0.15 },
  ],
  [
    { from: 0.4, to: 1.9, who: 2, phase: 0.1, lane: 0.1 },
    { from: 2.1, to: 3.5, who: 3, phase: 0.8, lane: -0.15 },
  ],
  [
    { from: 0.2, to: 1.7, who: 1, phase: 0.9, lane: -0.1 },
    { from: 2.4, to: 3.7, who: 0, phase: 0.35, lane: 0.15 },
  ],
  [
    { from: 0.5, to: 1.8, who: 3, phase: 0.55, lane: 0.1 },
    { from: 2.2, to: 3.6, who: 2, phase: 0.15, lane: -0.1 },
  ],
];

export const walksOf = (row: number): readonly Walk[] => WALKS[row % WALKS.length]!;

/** Points of the way for each step, enough for the feet to rise and fall. */
const SAMPLES_PER_STEP = 4;

/**
 * The whole way there and back as the tables an animation reads: at each share of the time,
 * where the feet are and which way the person looks. It ends where it starts.
 */
export function walkTables({
  walk,
  kind,
  street,
  person,
}: {
  walk: Walk;
  kind: StreetKind;
  street: { width: number; top: number; height: number };
  /** Side of the picture of a person. */
  person: number;
}): { input: number[]; x: number[]; y: number[]; facing: number[]; steps: number } {
  const cell = street.width / 4;
  const steps = Math.max(2, Math.round(((walk.to - walk.from) * cell * 2) / (person * 0.3)));
  const count = steps * SAMPLES_PER_STEP;
  const input: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const facing: number[] = [];
  for (let index = 0; index <= count; index += 1) {
    const time = index / count;
    const at = (time + walk.phase) % 1;
    const isGoing = at < 0.5;
    const along = isGoing ? at * 2 : 2 - at * 2;
    const across = walk.from + (walk.to - walk.from) * along;
    const lift = Math.abs(Math.sin(time * steps * Math.PI)) * person * 0.04;
    input.push(time);
    x.push(across * cell);
    y.push(street.top + streetMiddle(kind, across) * street.height + walk.lane * person - lift);
    facing.push(isGoing ? 1 : -1);
  }
  return { input, x, y, facing, steps };
}
