import type { ComponentProps } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { UpgradeArrow } from '@/features/city/components/UpgradeArrow';
import { missingPrerequisites } from '@/features/technology/prerequisites';
import { Badge } from '@/shared/components/Badge';
import { ProgressEdge } from '@/shared/components/ProgressEdge';
import { Text } from '@/shared/components/Text';
import { Timer } from '@/shared/components/Timer';
import { technologyIcon } from '@/shared/components/technologyIcons';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** The rest are counted; the sheet lists them all. */
const REQUIREMENTS_SHOWN = 2;

export type TechnologyNodeCardProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
  technology: Technology;
  width: number;
  /** One size up, on a tablet. */
  isLarge?: boolean;
  /** Resolves a prerequisite's code to its full record, for the name in what it requires. */
  technologyByCode: Map<string, Technology>;
  /** The empire's one open research, or null. Only read when this card is in-progress. */
  activeResearch: ActiveResearch | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /**
   * The research can be ordered now, by the same rule as the sheet's button. Without
   * a connection the card does not offer it, and keeps the arrow's place empty.
   */
  canResearch?: boolean;
  /** Its sheet is open. */
  isSelected?: boolean;
  onPress: (code: string) => void;
};

/**
 * A round corner badge, one per node state (locked/in-progress/completed).
 * Presence, not colour, is what "available" is missing — see 10-UI-SPEC.md §C.
 * It sits in the card's own top row, inside the card's clipped edge.
 */
function cornerBadgeStyle(size: number, fill: string, ring?: string): ViewStyle {
  return {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: fill,
    borderWidth: ring ? 1 : 0,
    borderColor: ring ?? 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/**
 * The tree's unit card. Its width is a share of the row and its height comes
 * from the text, its own or that of the card beside it, so a name or prerequisite wraps instead of being cut
 * (replaces 10-UI-SPEC.md's fixed 96x120pt — docs/gsd/DECISIONS.md). State comes straight from the server's
 * `state` field; this component never re-derives it. Every state pair differs
 * in at least one shape channel (border style, badge shape/presence, progress
 * bar presence) — never colour alone. The technology's icon stays `text.secondary`
 * in every state, exactly as `CitySlot`'s building glyph never changes tint.
 *
 * The arrow is no state of its own: it says that an available one can be ordered now.
 */
export function TechnologyNodeCard({
  ref,
  technology,
  width,
  isLarge = false,
  technologyByCode,
  activeResearch,
  clockSkewMs,
  canResearch = false,
  isSelected = false,
  onPress,
}: TechnologyNodeCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isOffline = useIsDeviceOffline();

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

  const level = `${technology.level}/${technology.max_level}`;
  const cornerSize = isLarge ? theme.spacing.xl : 20;
  const cornerIconSize = isLarge ? theme.spacing.lg : 12;
  const requirementVariant = isLarge ? 'body' : 'caption';

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      aria-selected={isSelected}
      // Only where the arrow adds something to what the card already reads out.
      accessibilityLabel={
        canResearch && !isOffline
          ? t('technology.card_accessible_researchable', {
              technology: t(technology.name_key),
              level: technology.level,
              max: technology.max_level,
            })
          : undefined
      }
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
      <View
        style={{
          gap: isLarge ? theme.spacing.sm : theme.spacing.xs,
          padding: isLarge ? theme.spacing.md : theme.spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <MaterialCommunityIcons
              name={technologyIcon(technology)}
              size={isLarge ? theme.spacing['2xl'] : theme.spacing.xl}
              color={theme.color.text.secondary}
            />
          </View>
          <Badge variant="neutral" label={level} isLarge={isLarge} style={{ alignSelf: 'center' }} />
          {canResearch && (
            // An icon's own line is taller than its glyph, and could grow the row. The box
            // stays without a connection, or the level would move.
            <View
              testID="technology-card-arrow"
              style={{
                width: cornerSize,
                height: cornerSize,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {!isOffline && <UpgradeArrow size={cornerSize} />}
            </View>
          )}
          {isLocked && (
            <View style={cornerBadgeStyle(cornerSize, theme.color.surface.overlay, theme.color.border.strong)}>
              <MaterialCommunityIcons
                name="lock-outline"
                size={cornerIconSize}
                color={theme.color.text.secondary}
              />
            </View>
          )}
          {isInProgress && (
            <View style={cornerBadgeStyle(cornerSize, theme.color.accent.bronze)}>
              <MaterialCommunityIcons
                name="progress-clock"
                size={cornerIconSize}
                color={theme.color.text.inverse}
              />
            </View>
          )}
          {technology.state === 'completed' && (
            <View style={cornerBadgeStyle(cornerSize, theme.color.success)}>
              <MaterialCommunityIcons
                name="check-circle"
                size={cornerIconSize}
                color={theme.color.text.inverse}
              />
            </View>
          )}
        </View>

        <Text variant={isLarge ? 'heading' : 'label'}>{t(technology.name_key)}</Text>

        {isInProgress && finishTimestamp !== null && <Timer targetTimestamp={finishTimestamp} />}

        {missing.slice(0, REQUIREMENTS_SHOWN).map((prerequisite) => {
          const required = technologyByCode.get(prerequisite.code);
          return (
            <Text
              key={prerequisite.code}
              variant={requirementVariant}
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
          <Text variant={requirementVariant} color={theme.color.text.secondary}>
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
