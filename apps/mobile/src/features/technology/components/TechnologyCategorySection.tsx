import type { RefObject } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { Text } from '@/shared/components/Text';
import { technologyCategoryIcon } from '@/shared/components/technologyIcons';
import { useTheme, type AppTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

import { TechnologyNodeCard } from './TechnologyNodeCard';
import { technologyPictureSize } from './TechnologyPicture';

export type TechnologyCategorySectionProps = {
  category: string;
  /** Its share of the measured tree. */
  width: number;
  /** The narrowest a card may be: see `minTechnologyCardWidth`. */
  minCardWidth: number;
  /** One size up, on a tablet. */
  isLarge: boolean;
  /** Already filtered to this category by the caller. */
  technologies: Technology[];
  technologyByCode: Map<string, Technology>;
  activeResearch: ActiveResearch | null;
  /** The technologies that can be ordered now. */
  researchableCodes: ReadonlySet<string>;
  /** The technology open in the sheet, or null. */
  selectedCode: string | null;
  /** Receives the card open in the sheet, when it is in this category. */
  selectedCardRef: RefObject<View | null>;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  onSelectTechnology: (code: string) => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

const CARDS_PER_ROW = 2;

/**
 * The narrowest card that still holds the longest single word of any catalogue
 * name ("Weaponsmithing", "fortificaciones"), and the picture beside the level.
 * Only the text grows with the system's font size.
 *
 * On a tablet the word shares its line with both.
 */
export function minTechnologyCardWidth(
  spacing: AppTheme['spacing'],
  fontScale: number,
  isLarge = false,
): number {
  const picture = technologyPictureSize(spacing, isLarge);
  const badgePadding = (spacing.sm + 1) * 2;

  if (!isLarge) {
    const longestWord = spacing['3xl'] * 2 + spacing.lg;
    const level = spacing.lg + spacing.xs;
    return (
      Math.max(
        Math.ceil(longestWord * fontScale),
        picture + spacing.xs + Math.ceil(level * fontScale) + badgePadding,
      ) +
      (spacing.sm + 1) * 2
    );
  }

  const longestWord = spacing['3xl'] * 4;
  const level = spacing['2xl'];
  return (
    Math.ceil((longestWord + level) * fontScale) +
    picture +
    badgePadding +
    spacing.sm * 4 +
    2
  );
}

/** Two equal cards to a row, or one when two would break a word. */
export function technologyCardWidth(rowWidth: number, minWidth: number, gap: number): number {
  const shared = Math.floor((rowWidth - gap * (CARDS_PER_ROW - 1)) / CARDS_PER_ROW);
  return shared >= minWidth ? shared : rowWidth;
}

/** The order of the cards in a category. */
export function inTierOrder(technologies: readonly Technology[]): Technology[] {
  return [...technologies].sort((a, b) => a.tier - b.tier);
}

/**
 * One category: a heading, then its cards in ascending `tier`, two to a row on a
 * phone and one on a tablet. A card alone in a row of two keeps its half. `tier` is
 * the server's own topological-depth field; this never re-derives graph structure.
 * A category with zero technologies in the current dataset renders nothing.
 */
export function TechnologyCategorySection({
  category,
  width,
  minCardWidth,
  isLarge,
  technologies,
  technologyByCode,
  activeResearch,
  researchableCodes,
  selectedCode,
  selectedCardRef,
  clockSkewMs,
  onSelectTechnology,
  onLayout,
}: TechnologyCategorySectionProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (technologies.length === 0) return null;

  const cardWidth = isLarge ? width : technologyCardWidth(width, minCardWidth, theme.spacing.sm);

  const iconSize = theme.spacing[isLarge ? '2xl' : 'xl'];

  return (
    <View
      onLayout={onLayout}
      style={{ width, gap: theme.spacing.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: isLarge ? theme.spacing.sm : theme.spacing.xs }}>
        <MaterialCommunityIcons
          name={technologyCategoryIcon(category)}
          size={iconSize}
          color={theme.color.text.secondary}
          // An icon's own line is taller than its glyph, and than the title beside it.
          style={{ lineHeight: iconSize }}
        />
        <Text accessibilityRole="header" variant={isLarge ? 'title' : 'heading'}>
          {t(`technology.category_${category}`)}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          // Cards side by side end together.
          alignItems: 'stretch',
          gap: theme.spacing.sm,
        }}
      >
        {inTierOrder(technologies).map((tech) => (
          <TechnologyNodeCard
            key={tech.code}
            ref={tech.code === selectedCode ? selectedCardRef : undefined}
            technology={tech}
            width={cardWidth}
            isLarge={isLarge}
            technologyByCode={technologyByCode}
            activeResearch={activeResearch}
            canResearch={researchableCodes.has(tech.code)}
            isSelected={tech.code === selectedCode}
            clockSkewMs={clockSkewMs}
            onPress={onSelectTechnology}
          />
        ))}
      </View>
    </View>
  );
}
