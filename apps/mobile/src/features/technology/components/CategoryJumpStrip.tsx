import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { technologyCategoryIcon } from '@/shared/components/technologyIcons';
import { scrollTo } from '@/shared/utils/scrollTo';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * The fixed order docs/game-design/technology.md declares — a stable order the
 * player learns once, not a dynamic sort. All 8 chips render regardless of how
 * many technologies a category currently holds; nothing is hidden or filtered
 * by this strip, only navigated to.
 */
export const CATEGORY_ORDER = [
  'economy',
  'military',
  'defense',
  'logistics',
  'construction',
  'exploration',
  'alliance',
  'siege',
] as const;

/** How much of the chip at the right edge has to show for it to read as cut, not as a sliver. */
const MIN_CUT = 1 / 3;

type Chip = { x: number; width: number };

/**
 * The row of chips, each widened by the same amount so that the strip, at rest,
 * ends in the middle of one: a chip cut in half says there are more, a whole one
 * does not. As they come when all of them fit, or when the strip already ends far
 * enough inside one: stretched back to the chip before it, a label a point longer
 * would leave every chip much wider and one fewer on screen.
 */
export function chipRow(stripWidth: number, widths: number[], edge: number, gap: number): Chip[] {
  const total = widths.reduce((sum, width) => sum + width + gap, edge * 2 - gap);

  let stretch = 0;
  let start = edge;
  if (stripWidth > 0 && total > stripWidth) {
    for (const [index, width] of widths.entries()) {
      const visible = stripWidth - start;
      if (visible < width * MIN_CUT) break;
      stretch = Math.max(0, visible - width / 2) / (index + 0.5);
      start += width + gap;
    }
  }

  let x = edge;
  return widths.map((width) => {
    const chip = { x, width: width + stretch };
    x += chip.width + gap;
    return chip;
  });
}

/**
 * Where to scroll the strip so the current chip is near its middle and the one
 * at the right edge is cut in half, for the same reason as in `chipRow`.
 */
export function stripOffset(chips: Chip[], index: number, stripWidth: number, edge: number): number {
  const chip = chips[index];
  if (!chip) return 0;

  const centred = chip.x - (stripWidth - chip.width) / 2;
  if (centred <= 0) return 0;

  const cuts = chips
    .slice(index + 1)
    .map(({ x, width }) => x + width / 2 - stripWidth)
    .filter((offset) => offset >= 0 && offset <= chip.x - edge)
    .sort((a, b) => Math.abs(a - centred) - Math.abs(b - centred));
  return cuts[0] ?? centred;
}

export type CategoryJumpStripProps = {
  /** The category the tree is showing. */
  current: string | null;
  /** Goes up when a card is opened: its chip comes back even if it was already current. */
  cardsShown: number;
  onSelect: (category: string) => void;
};

/**
 * Sticky navigation to a section's measured offset — convenience only, nothing
 * is hidden. Each chip clears 44x44pt via an explicit `minHeight` plus
 * `hitSlop`, because `__tests__/touch-targets.test.tsx` exercises `Button` and
 * `BottomSheet` directly and will not catch an undersized bespoke `Pressable`
 * built for this screen (10-UI-SPEC.md's Layout Strategy §6).
 */
export function CategoryJumpStrip({ current, cardsShown, onSelect }: CategoryJumpStripProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  const stripRef = useRef<ScrollView>(null);
  const [stripWidth, setStripWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<Partial<Record<string, number>>>({});

  const edge = theme.spacing.lg;
  const gap = theme.spacing.sm;
  const padding = theme.spacing.sm;
  const border = 1;
  const inset = (padding + border) * 2;
  // The labels are measured and the chips worked out from them: a chip's own
  // `onLayout` does not report, on the web, a change in its padding.
  const chips = useMemo(() => {
    const labels = CATEGORY_ORDER.flatMap((category) => labelWidths[category] ?? []);
    return labels.length === CATEGORY_ORDER.length
      ? chipRow(stripWidth, labels.map((label) => label + inset), edge, gap)
      : [];
  }, [stripWidth, labelWidths, inset, edge, gap]);

  // What the strip was last scrolled for.
  const shown = useRef<{ current: string | null; cardsShown: number } | null>(null);
  useEffect(() => {
    const index = CATEGORY_ORDER.findIndex((category) => category === current);
    // The labels can be measured before the strip. With no width there is no offset to
    // work out, and scrolling to a wrong one left the strip there when it opened.
    if (chips.length === 0 || index < 0 || stripWidth === 0) return;

    const last = shown.current;
    shown.current = { current, cardsShown };
    const position = { x: stripOffset(chips, index, stripWidth, edge) };
    // Movement is for a change of category. A new measure just puts the strip in place.
    if (last !== null && (last.current !== current || last.cardsShown !== cardsShown)) {
      void scrollTo(stripRef.current, position);
    } else {
      stripRef.current?.scrollTo({ ...position, animated: false });
    }
  }, [current, cardsShown, chips, stripWidth, edge]);

  const [scrollX] = useState(() => new Animated.Value(0));
  const lastChip = chips[chips.length - 1];
  const contentWidth = lastChip ? lastChip.x + lastChip.width + edge : 0;
  const overflow = contentWidth - stripWidth;
  const trackWidth = Math.max(0, stripWidth - 2 * edge);
  const strip = (
    <ScrollView
      ref={stripRef}
      onScroll={(event) => scrollX.setValue(event.nativeEvent.contentOffset.x)}
      scrollEventThrottle={16}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(event) => setStripWidth(event.nativeEvent.layout.width)}
      // A ScrollView grows and shrinks with its siblings by default: the tree
      // below used to squash this strip and the empty state used to stretch it.
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{
        flexDirection: 'row',
        gap,
        paddingHorizontal: edge,
        paddingVertical: theme.spacing.sm,
      }}
    >
      {CATEGORY_ORDER.map((category, index) => {
        const isCurrent = category === current;
        const chip = chips[index];
        const label = labelWidths[category];
        const side = chip && label !== undefined ? (chip.width - label) / 2 - border : padding;

        return (
          <Pressable
            key={category}
            accessibilityRole="button"
            aria-selected={isCurrent}
            hitSlop={theme.spacing.sm}
            onPress={() => onSelect(category)}
            style={{
              minHeight: theme.minTouchTarget,
              justifyContent: 'center',
              // A thicker outline, so it does not depend on hue. Not a filled chip:
              // that is what the sheet's own action looks like. The padding gives
              // the extra width back, so nothing moves.
              paddingHorizontal: side - (isCurrent ? border : 0),
              borderRadius: theme.radius.md,
              borderWidth: isCurrent ? border * 2 : border,
              borderColor: isCurrent ? theme.color.accent.bronze : theme.color.border.subtle,
              backgroundColor: isCurrent ? theme.color.surface.overlay : theme.color.surface.raised,
            }}
          >
            <View
              onLayout={(event) => {
                const { width } = event.nativeEvent.layout;
                setLabelWidths((widths) =>
                  widths[category] === width ? widths : { ...widths, [category]: width },
                );
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
            >
              <MaterialCommunityIcons
                aria-hidden
                name={technologyCategoryIcon(category)}
                size={theme.spacing.lg}
                color={isCurrent ? theme.color.accent.bronze : theme.color.text.secondary}
              />
              <Text variant="label">{t(`technology.category_${category}`)}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
  const thumbWidth = trackWidth * stripWidth / Math.max(1, contentWidth);
  return (
    <View style={{ flexShrink: 0 }}>
      {strip}
      {overflow > 1 && trackWidth > 0 && (
        <View
          testID="category-scroll-track"
          aria-hidden
          pointerEvents="none"
          style={{
            position: 'absolute', bottom: 2, left: edge, right: edge,
            height: theme.spacing.xs, borderRadius: theme.radius.md,
            backgroundColor: theme.color.border.subtle,
          }}
        >
          <Animated.View
            style={{
              width: thumbWidth, height: '100%', borderRadius: theme.radius.md,
              backgroundColor: theme.color.text.secondary,
              transform: [{
                translateX: scrollX.interpolate({
                  inputRange: [0, overflow],
                  outputRange: [0, trackWidth - thumbWidth],
                  extrapolate: 'clamp',
                }),
              }],
            }}
          />
        </View>
      )}
    </View>
  );
}
