import React from 'react';
import { useWindowDimensions, View, type ViewProps } from 'react-native';
import { getLocales } from 'expo-localization';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { resolveLocale, type Locale } from '@castleroyale/localization';
import { Text } from './Text';
import { RESOURCE_KEYS, STORAGE_FULL_ICON } from './resourceIcons';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import type { ResourceKey } from '@castleroyale/tooling/design-tokens';

export interface ResourceCounterProps extends ViewProps {
  resource: ResourceKey;
  amount: number;
  icon?: React.ReactNode;
  /** When present, renders the 4pt capacity meter below the numeral row. */
  capacity?: number;
  /** When true, shows the MAX caption, beside the icon or the numeral. */
  isFull?: boolean;
  /**
   * The localised "storage full" caption (e.g. "MAX"). Passed down rather than
   * looked up here so this component depends on no translation key of its own.
   */
  fullLabel?: string;
  /** Characters of the longest amount in the bar, so that its counters match. This one's by default. */
  longestLength?: number;
}

const deviceLocale = (): Locale => resolveLocale(getLocales()[0]?.languageTag);

/**
 * "1.2M" in English, "1,2M" in Portuguese and Spanish, where the point already
 * separates thousands. The suffix is the same in all three, so the text is no
 * wider in any of them. The language is the device's unless one is given.
 *
 * Rounded down, never up: 1,960 as "2K" would promise 40 that are not there. For what is owned
 * only; a cost is written in full by `formatResourceCost`.
 */
export function formatResourceAmount(amount: number, locale: Locale = deviceLocale()): string {
  // Cut to whole tenths of the unit first, so that `toFixed` has nothing left to round up.
  const shorten = (unit: number) =>
    (Math.floor(amount / (unit / 10)) / 10)
      .toFixed(1)
      .replace(/\.0$/, '')
      .replace('.', locale === 'en' ? '.' : ',');

  if (amount >= 1000000) return `${shorten(1000000)}M`;
  if (amount >= 1000) return `${shorten(1000)}K`;
  return Math.floor(amount).toString();
}

/**
 * Characters that an amount takes. While it is changing, the tenths that a round value leaves
 * out still count: "199.9K", "200K" and "200.1K" would otherwise resize the bar twice in passing.
 */
export function resourceAmountLength(amount: number, isChanging: boolean): number {
  const text = formatResourceAmount(amount);
  return text.length + (isChanging && /^\d+[KM]$/.test(text) ? 2 : 0);
}

/**
 * "Wood 1,200 · Stone 60", exact: a shortened cost would look smaller or larger than it
 * is. Zero-cost resources are omitted; an all-zero cost
 * returns '' and the caller renders `progression.no_cost` instead. Restores,
 * verbatim in behaviour, the `formatCost` helper deleted with the pre-Phase-07
 * card list — exported this time, since the upgrade sheet needs it now and a
 * future screen (Phase 12's training queue) will too.
 */
export function formatResourceCost(
  cost: Partial<Record<ResourceKey, number>>,
  resourceLabel: (resource: ResourceKey) => string,
  locale: Locale,
): string {
  return RESOURCE_KEYS.filter((resource) => (cost[resource] ?? 0) > 0)
    .map((resource) => `${resourceLabel(resource)} ${formatInteger(cost[resource] ?? 0, locale)}`)
    .join(' · ');
}

/** Widths over the font size in the system font: "999.9M" in semibold, and "MAX". */
const LONGEST_AMOUNT = 3.65;
const LONGEST_AMOUNT_LENGTH = '999.9M'.length;
const LONGEST_SIGNAL = 2.35;

type CounterLayout = {
  /** Icon, numeral and signal share one line, on a tablet. */
  isInline: boolean;
  numeral: 'label' | 'numeric' | 'heading' | 'title';
  /** Keeps the numeral clear of the next counter, where the longest one fills its own. */
  numeralMargin: number;
  /** The signal's own size. */
  signal: 'caption' | 'label' | 'body';
  /** Whether the storage-full glyph goes before the signal. */
  hasSignalGlyph: boolean;
  /** Height of the line that holds the icon. */
  iconLine: number;
  /** Height of everything above the meter. */
  reading: number;
};

/**
 * On a tablet, one line with the largest numeral that leaves room for the signal
 * beside the longest amount when the five counters share the width of the window.
 * A narrower window, or text enlarged past that, gets the two lines of a phone.
 * On the narrowest phones "999.9K" fills its counter, so while the bar shows an amount that
 * long all five numerals go one size down, unless the player asked for larger text.
 * Nothing else depends on the amounts, so that all five counters match.
 */
function useCounterLayout(longestLength = LONGEST_AMOUNT_LENGTH): CounterLayout {
  const { spacing, typography } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();
  const lineOf = (variant: 'caption' | CounterLayout['numeral']) =>
    typography[variant].lineHeight * fontScale;

  if (!isTablet) {
    const bar = width - spacing.sm * 2 - spacing.xs * (RESOURCE_KEYS.length - 1);
    // The bar's own gap is half of the air wanted before the next numeral.
    const room = bar / RESOURCE_KEYS.length - spacing.xs;
    const longest = typography.numeric.size * LONGEST_AMOUNT;
    const isNarrow = room < longest;
    const shown = longest * (longestLength / LONGEST_AMOUNT_LENGTH);
    const isSmall = isNarrow && fontScale <= 1 && room < shown * fontScale;
    const iconLine = lineOf('caption');
    // The same line height at both sizes.
    const reading = iconLine + lineOf('numeric');
    return {
      isInline: false,
      numeral: isSmall ? 'label' : 'numeric',
      numeralMargin: isNarrow ? spacing.xs : 0,
      signal: 'caption',
      hasSignalGlyph: false,
      iconLine,
      reading,
    };
  }

  // What is left of a counter's share after its icon, its gaps and the bar's.
  const room = width / RESOURCE_KEYS.length - spacing.xl - spacing.lg;
  // The longest amounts, "999.9K" and "999.9M", are up to 3.7 times their font size
  // wide, and "MAX" 2.3 times.
  const hasRoomFor = (numeral: 'heading' | 'title', scale: number) =>
    room >= (typography[numeral].size * 3.7 + typography.label.size * 2.3) * scale;

  // Chosen before the player's font size, so that a larger one never picks a smaller numeral.
  const numeral = hasRoomFor('title', 1) ? 'title' : 'heading';
  const isInline = hasRoomFor(numeral, fontScale);
  const iconLine = Math.max(spacing.xl, lineOf(isInline ? numeral : 'label'));
  const reading = isInline ? iconLine : iconLine + lineOf(numeral);
  // The signal follows only beside the largest numeral, and only into room nothing else
  // uses: the counter's exact share, less its icon and the two gaps.
  const bar = width - spacing.sm * 2 - spacing.xs * (RESOURCE_KEYS.length - 1);
  const exactRoom = bar / RESOURCE_KEYS.length - spacing.xl - spacing.xs * 2;
  const longest = typography.title.size * LONGEST_AMOUNT + typography.body.size * LONGEST_SIGNAL;
  const signal =
    isInline && numeral === 'title' && exactRoom >= longest * fontScale ? 'body' : 'label';
  return {
    isInline,
    numeral,
    numeralMargin: 0,
    signal,
    hasSignalGlyph: !isInline,
    iconLine,
    reading,
  };
}

/** Height of a metered counter, for the skeleton that stands in for it. */
export function useResourceCounterHeight(): number {
  const theme = useTheme();
  return useCounterLayout().reading + theme.spacing.xs * 2;
}

/**
 * The icon and the full-storage signal share the first line, and the numeral has
 * the second to itself: five counters fit a 360pt screen, and a full one is no
 * taller than the rest. The resource's colour stays on the icon and the meter,
 * since not all of them reach 4.5:1 as text in both themes.
 *
 * On a phone the word alone is the signal: a glyph before it would leave it against
 * the next counter's icon. On a tablet all three share one line, again with the word
 * alone. The numeral keeps its size, and the signal gives way when both do not fit.
 */
export function ResourceCounter({
  resource,
  amount,
  icon,
  capacity,
  isFull,
  fullLabel,
  longestLength = resourceAmountLength(amount, false),
  style,
  ...rest
}: ResourceCounterProps) {
  const theme = useTheme();
  const { isInline, numeral, numeralMargin, signal, hasSignalGlyph, iconLine } =
    useCounterLayout(longestLength);
  const hasMeter = typeof capacity === 'number';
  const percent =
    hasMeter && capacity > 0 ? Math.min(100, Math.max(0, (amount / capacity) * 100)) : 0;

  const amountText = (
    <Text
      variant={numeral}
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[
        numeral !== 'numeric' && {
          fontWeight: theme.typography.numeric.weight,
          fontVariant: [theme.typography.numeric.variant],
        },
        numeralMargin > 0 && { marginRight: numeralMargin },
        isInline && { flexShrink: 0, maxWidth: '100%' },
      ]}
    >
      {formatResourceAmount(amount)}
    </Text>
  );
  const signalText = isFull && fullLabel && (
    <Text
      variant={signal}
      numberOfLines={1}
      adjustsFontSizeToFit
      color={theme.color.warning}
      style={{ flexShrink: 1, fontWeight: theme.typography.numeric.weight }}
    >
      {fullLabel}
    </Text>
  );

  const inlineReading = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: iconLine,
        gap: theme.spacing.xs,
      }}
    >
      {icon}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'baseline',
          gap: theme.spacing.xs,
        }}
      >
        {amountText}
        {signalText}
      </View>
    </View>
  );

  const stackedReading = (
    <View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          // Exact, not a minimum: an icon's own line box is taller than its glyph.
          height: iconLine,
          gap: theme.spacing.xs,
        }}
      >
        {icon}
        {isFull && (
          // Tighter than the room before the next counter, which the end padding keeps
          // even for enlarged text, so the signal reads as this one's.
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.xs / 2,
              ...(!hasSignalGlyph && { paddingRight: theme.spacing.xs }),
            }}
          >
            {hasSignalGlyph && (
              <MaterialCommunityIcons
                name={STORAGE_FULL_ICON}
                size={12}
                color={theme.color.warning}
              />
            )}
            {signalText}
          </View>
        )}
      </View>
      {amountText}
    </View>
  );

  return (
    <View style={[{ gap: theme.spacing.xs }, style]} {...rest}>
      {isInline ? inlineReading : stackedReading}
      {hasMeter && (
        <View
          style={{
            height: theme.spacing.xs,
            width: '100%',
            backgroundColor: theme.color.border.subtle,
            borderRadius: theme.radius.full,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${percent}%`,
              backgroundColor: theme.resourceColors[resource],
            }}
          />
        </View>
      )}
    </View>
  );
}
