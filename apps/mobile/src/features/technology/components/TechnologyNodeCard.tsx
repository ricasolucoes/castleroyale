import type { ComponentProps } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { missingPrerequisites } from '@/features/technology/prerequisites';
import { Badge } from '@/shared/components/Badge';
import { ProgressEdge } from '@/shared/components/ProgressEdge';
import { Text } from '@/shared/components/Text';
import { Timer } from '@/shared/components/Timer';
import { technologyIcon } from '@/shared/components/technologyIcons';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** The rest are counted; the sheet lists them all. */
const REQUIREMENTS_SHOWN = 2;

export type TechnologyNodeCardProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
  technology: Technology;
  /** Share of the measured lane; undefined until the lane has been measured. */
  width: number | undefined;
  /** Resolves a prerequisite's code to its full record, for the name in what it requires. */
  technologyByCode: Map<string, Technology>;
  /** The empire's one open research, or null. Only read when this card is in-progress. */
  activeResearch: ActiveResearch | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /** Its sheet is open. */
  isSelected?: boolean;
  onPress: (code: string) => void;
};

/**
 * A 20pt corner badge, one per node state (locked/in-progress/completed).
 * Presence, not colour, is what "available" is missing — see 10-UI-SPEC.md §C.
 * It sits in the card's own top row: hanging over the edge, the lane's
 * ScrollView clipped it.
 */
function cornerBadgeStyle(fill: string, ring?: string): ViewStyle {
  return {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: fill,
    borderWidth: ring ? 1 : 0,
    borderColor: ring ?? 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/**
 * The tree's unit card. Its width is a share of the lane and its height comes
 * from the text, so a name or prerequisite wraps instead of being cut
 * (replaces 10-UI-SPEC.md's fixed 96x120pt — docs/gsd/DECISIONS.md). State comes straight from the server's
 * `state` field; this component never re-derives it. Every state pair differs
 * in at least one shape channel (border style, badge shape/presence, progress
 * bar presence) — never colour alone. The category icon stays `text.secondary`
 * in every state, exactly as `CitySlot`'s building glyph never changes tint.
 */
export function TechnologyNodeCard({
  ref,
  technology,
  width,
  technologyByCode,
  activeResearch,
  clockSkewMs,
  isSelected = false,
  onPress,
}: TechnologyNodeCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  const isInProgress = technology.state === 'in_progress';
  const isLocked = technology.state === 'locked';

  // Only an in-progress card needs a ticking clock; every other state renders
  // once and stays still.
  const nowMs = useTickingNow(isInProgress);
  const percent =
    isInProgress && activeResearch
      ? progressPercent(
          activeResearch.started_at,
          activeResearch.finishes_at,
          nowMs,
          clockSkewMs,
        )
      : 0;
  const finishTimestamp =
    isInProgress && activeResearch
      ? Date.parse(activeResearch.finishes_at) + clockSkewMs
      : null;

  // Only what is missing, and only while it locks: on a card the player can
  // already research, a requirement reads as one more thing to do.
  const missing = isLocked ? missingPrerequisites(technology, technologyByCode) : [];
  const unlisted = missing.length - REQUIREMENTS_SHOWN;

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      aria-selected={isSelected}
      onPress={() => onPress(technology.code)}
      style={{
        width,
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderStyle: isLocked ? 'dashed' : 'solid',
        borderColor: isLocked ? theme.color.border.subtle : theme.color.border.strong,
        backgroundColor: isLocked ? theme.color.bg.sunken : theme.color.surface.raised,
        overflow: 'hidden',
      }}
    >
      <View style={{ gap: theme.spacing.xs, padding: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <MaterialCommunityIcons
              name={technologyIcon(technology.category)}
              size={theme.spacing.xl}
              color={theme.color.text.secondary}
            />
          </View>
          <Badge
            variant="neutral"
            label={`${technology.level}/${technology.max_level}`}
            style={{ alignSelf: 'center' }}
          />
          {isLocked && (
            <View style={cornerBadgeStyle(theme.color.surface.overlay, theme.color.border.strong)}>
              <MaterialCommunityIcons
                name="lock-outline"
                size={12}
                color={theme.color.text.secondary}
              />
            </View>
          )}
          {isInProgress && (
            <View style={cornerBadgeStyle(theme.color.accent.bronze)}>
              <MaterialCommunityIcons
                name="progress-clock"
                size={12}
                color={theme.color.text.inverse}
              />
            </View>
          )}
          {technology.state === 'completed' && (
            <View style={cornerBadgeStyle(theme.color.success)}>
              <MaterialCommunityIcons
                name="check-circle"
                size={12}
                color={theme.color.text.inverse}
              />
            </View>
          )}
        </View>

        <Text variant="label">{t(technology.name_key)}</Text>

        {isInProgress && finishTimestamp !== null && <Timer targetTimestamp={finishTimestamp} />}

        {missing.slice(0, REQUIREMENTS_SHOWN).map((prerequisite) => {
          const required = technologyByCode.get(prerequisite.code);
          return (
            <Text
              key={prerequisite.code}
              variant="caption"
              color={theme.color.text.secondary}
            >
              {t('technology.requires_level', {
                technology: required ? t(required.name_key) : prerequisite.code,
                level: prerequisite.level,
              })}
            </Text>
          );
        })}
        {unlisted > 0 && (
          <Text variant="caption" color={theme.color.text.secondary}>
            {t('technology.requires_more', { count: unlisted })}
          </Text>
        )}
      </View>

      {/* Same accent as a selected plot. Drawn inside the card's own border and
          over its padding: a locked card keeps its dashes, and nothing moves. */}
      {isSelected && (
        <View
          testID="technology-card-selection"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            pointerEvents: 'none',
            borderWidth: theme.spacing.xs / 2,
            borderRadius: theme.radius.md - 1,
            borderColor: theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold,
          }}
        />
      )}

      {isInProgress && <ProgressEdge percent={percent} />}
    </Pressable>
  );
}
