/**
 * Width of a text on one line, in ems, from five widths; the digits are bold. Never under the
 * real width in San Francisco, the widest system font we ship on: a name that
 * passes here fits. `onTextLayout` would measure it, but not on web, and only
 * after a first frame with the wrong height.
 */
function textEms(text: string): number {
  let ems = 0;
  for (const letter of text) {
    if (/[ijlIíÍ :]/.test(letter)) ems += 0.27;
    else if (/\d/.test(letter)) ems += 0.7;
    else if (/[frt]/.test(letter)) ems += 0.375;
    else if (/[mwMW]/.test(letter)) ems += 0.875;
    else ems += letter === letter.toLowerCase() ? 0.58 : 0.71;
  }
  return ems;
}

/**
 * A level and a name, broken between words to fit in `width` points at this font size.
 * The level never stays alone on a line: with a single long word they pass the width.
 */
export function breakLines(text: string, fontSize: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    const canBreak = lines.length > 0 || line.includes(' ');
    if (canBreak && textEms(longer) * fontSize > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

/** Smallest letters on a plate, in points on the screen. */
export const MIN_NAME_SIZE = 11;

/** A name of several words gives this much of its size before it takes a second line. */
const ONE_LINE_SIZE = 11 / 12;

/** How much wider than the real text the measure may be before it counts as not fitting. */
const MEASURE_SLACK = 2;

/** Step of the search for a size, in points. */
const SIZE_STEP = 0.1;

export type CaptionMetrics = {
  /** Room for the text across the plate, its padding already out. */
  width: number;
  /** Air between the level and name and a countdown beside them. */
  gap: number;
  /** Above and below the text, both sides together. */
  padding: number;
  text: { size: number; lineHeight: number };
  timer: { size: number; lineHeight: number };
};

type Fit = {
  /**
   * On two lines at most. The break is written in it: a plate around a text that wraps
   * by itself is as wide as the plot, with air at both sides.
   */
  text: string;
  /** Size of the letters over their own size, 1 or less. */
  scale: number;
  /** Of the longest line, by the same measure. */
  width: number;
};

export type Caption = Fit & {
  height: number;
  /** One word too long to share its line: `text` is the name alone, the level goes above it. */
  isLevelApart: boolean;
  /** The countdown fits beside the name, and takes no line of its own. */
  isInline: boolean;
  /** Of the text and the countdown, however they share the plate. */
  contentWidth: number;
};

/** The text at the largest size, from its own down to `minSize`, that fits in the lines given. */
function fitText(
  text: string,
  size: number,
  width: number,
  { maxLines, minSize }: { maxLines: number; minSize: number },
): Fit | null {
  const floor = Math.min(size, minSize);
  const steps = Math.ceil((size - floor) / SIZE_STEP);
  for (let step = 0; step <= steps; step += 1) {
    const tried = Math.max(floor, size - step * SIZE_STEP);
    const lines = maxLines === 1 ? [text] : breakLines(text, tried, width);
    const widest = Math.max(...lines.map(textEms)) * tried;
    // The slack is only for the last size: before it, a smaller letter is the answer.
    const room = tried === floor ? width + MEASURE_SLACK : width;
    if (lines.length <= maxLines && widest <= room) {
      return { text: lines.join('\n'), scale: tried / size, width: widest };
    }
  }
  return null;
}

/**
 * The plate with the level and the name, and the countdown of a building under way.
 * A name too long for its line gives, in this order: a little of its size, a break
 * between words, and the level, which goes above it.
 */
export function measureCaption(
  text: string,
  timer: string | null,
  { width, gap, padding, text: name, timer: digits }: CaptionMetrics,
): Caption {
  const words = text.split(' ');
  const isOneWord = words.length <= 2;
  const together =
    fitText(text, name.size, width, {
      maxLines: 1,
      minSize: isOneWord ? MIN_NAME_SIZE : Math.max(MIN_NAME_SIZE, name.size * ONE_LINE_SIZE),
    }) ??
    (isOneWord
      ? null
      : fitText(text, name.size, width, { maxLines: 2, minSize: MIN_NAME_SIZE }));
  const alone = words.slice(1).join(' ');
  const fit = together ??
    fitText(alone, name.size, width, { maxLines: isOneWord ? 1 : 2, minSize: MIN_NAME_SIZE }) ?? {
      text: alone,
      scale: Math.min(1, MIN_NAME_SIZE / name.size),
      width,
    };

  const textHeight = fit.text.split('\n').length * name.lineHeight;
  const timerWidth = timer === null ? 0 : textEms(timer) * digits.size;
  const inlineWidth = fit.width + gap + timerWidth;
  const isInline = timer !== null && !fit.text.includes('\n') && inlineWidth <= width;
  let height = textHeight;
  if (isInline) height = Math.max(name.lineHeight, digits.lineHeight);
  else if (timer !== null) height += digits.lineHeight;
  return {
    ...fit,
    height: height + padding,
    isLevelApart: together === null,
    isInline,
    contentWidth: isInline ? inlineWidth : Math.max(fit.width, timerWidth),
  };
}
