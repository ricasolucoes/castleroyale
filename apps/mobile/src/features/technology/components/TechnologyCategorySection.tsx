import type { RefObject } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { Text } from '@/shared/components/Text';
import { technologyIcon } from '@/shared/components/technologyIcons';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

import { TechnologyNodeCard } from './TechnologyNodeCard';

export type TechnologyCategorySectionProps = {
  category: string;
  /** Measured by the screen. Zero until the first layout pass. */
  width: number;
  /** Already filtered to this category by the caller. */
  technologies: Technology[];
  technologyByCode: Map<string, Technology>;
  activeResearch: ActiveResearch | null;
  /** The technology open in the sheet, or null. */
  selectedCode: string | null;
  /** Receives the card under research, when it is in this category. */
  activeCardRef: RefObject<View | null>;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  onSelectTechnology: (code: string) => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

/** The narrowest card that still holds the longest single word of any catalogue name. */
export function minTechnologyCardWidth(spacingUnit: number): number {
  return spacingUnit * 3;
}

/**
 * Cards share the lane's whole width. When they do not all fit at `minWidth`,
 * the last visible one is cut in half so the lane reads as scrollable.
 */
export function technologyCardWidth(
  laneWidth: number,
  count: number,
  minWidth: number,
  gap: number,
): number | undefined {
  if (laneWidth <= 0 || count <= 0) return undefined;

  const evenWidth = (laneWidth - gap * (count - 1)) / count;
  if (count === 1 || evenWidth >= minWidth) return Math.floor(evenWidth);

  const whole = Math.max(1, Math.floor((laneWidth - minWidth / 2) / (minWidth + gap)));
  return Math.floor((laneWidth - gap * whole) / (whole + 0.5));
}

/**
 * One category: a heading, then one horizontal lane per non-empty `tier`
 * present in this category, ascending, skipping any tier with no nodes here
 * (10-UI-SPEC.md's Military example — tier 1 skipped silently). `tier` is the
 * server's own topological-depth field; this never re-derives graph structure.
 * A category with zero technologies in the current dataset renders nothing.
 */
export function TechnologyCategorySection({
  category,
  width,
  technologies,
  technologyByCode,
  activeResearch,
  selectedCode,
  activeCardRef,
  clockSkewMs,
  onSelectTechnology,
  onLayout,
}: TechnologyCategorySectionProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (technologies.length === 0) return null;

  const tiers = Array.from(new Set(technologies.map((tech) => tech.tier))).sort((a, b) => a - b);

  return (
    <View
      onLayout={onLayout}
      style={{ width: width > 0 ? width : '100%', gap: theme.spacing.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
        <MaterialCommunityIcons
          name={technologyIcon(category)}
          size={theme.spacing.xl}
          color={theme.color.text.secondary}
        />
        <Text variant="heading">{t(`technology.category_${category}`)}</Text>
      </View>

      {tiers.map((tier) => {
        const lane = technologies.filter((tech) => tech.tier === tier);
        const cardWidth = technologyCardWidth(
          width,
          lane.length,
          minTechnologyCardWidth(theme.spacing['3xl']),
          theme.spacing.sm,
        );

        return (
          <ScrollView
            key={tier}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: theme.spacing.sm }}
          >
            {lane.map((tech) => (
              <TechnologyNodeCard
                key={tech.code}
                ref={tech.code === activeResearch?.technology_code ? activeCardRef : undefined}
                technology={tech}
                width={cardWidth}
                technologyByCode={technologyByCode}
                activeResearch={activeResearch}
                isSelected={tech.code === selectedCode}
                clockSkewMs={clockSkewMs}
                onPress={onSelectTechnology}
              />
            ))}
          </ScrollView>
        );
      })}
    </View>
  );
}
