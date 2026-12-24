/**
 * The part of a path the map's figures need. Skia's `SkPath` satisfies it, and so
 * does `svgPath` below, so a figure is written once and drawn with or without Skia.
 */
export type PathSink = {
  moveTo: (x: number, y: number) => unknown;
  lineTo: (x: number, y: number) => unknown;
  quadTo: (cx: number, cy: number, x: number, y: number) => unknown;
  close: () => unknown;
};

/** Collects a figure as the `d` attribute of an SVG path. */
export function svgPath(): PathSink & { toString: () => string } {
  const parts: string[] = [];
  return {
    moveTo: (x, y) => parts.push(`M${x} ${y}`),
    lineTo: (x, y) => parts.push(`L${x} ${y}`),
    quadTo: (cx, cy, x, y) => parts.push(`Q${cx} ${cy} ${x} ${y}`),
    close: () => parts.push('Z'),
    toString: () => parts.join(''),
  };
}
