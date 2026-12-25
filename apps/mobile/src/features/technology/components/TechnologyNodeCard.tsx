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
import { spokenDuration, useMinutesLeft } from '@/shared/utils/spokenDuration';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** The rest are counted; the sheet lists them all. */
const REQUIREMENTS_SHOWN = 2;

export type TechnologyNodeCardProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
  technology: Technology;
  width: number;
  /** On a tablet: larger, with the name beside the icon, for a card as wide as its category. */
  isLarge?: boolean;
  /** Resolves a prerequisite's code to its full record, for the name in what it requires. */
  technologyByCode: Map<string, Technology>;
  /** The empire's one open research, or null. Only read when this card is in-progress. */
  activeResearch: ActiveResearch | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /**
   * The research can be ordered now, by the same rule as the sheet's button. Without
   * a connection the card does not offer it, and is like one with no arrow.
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
  const offersResearch = canResearch && !isOffline;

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
  const requirements = [
    ...missing.slice(0, REQUIREMENTS_SHOWN).map((prerequisite) => {
      const required = technologyByCode.get(prerequisite.code);
      return {
        code: prerequisite.code,
        text: t('technology.requires_level', {
          technology: required ? t(required.name_key) : prerequisite.code,
          level: prerequisite.level,
        }),
      };
    }),
    ...(unlisted > 0
      ? [{ code: 'others', text: t('technology.requires_more', { count: unlisted }) }]
      : []),
  ];

  // What the card says with icons alone, a screen reader hears in words.
  const status = offersResearch ? 'researchable' : technology.state;
  const minutesLeft = useMinutesLeft(finishTimestamp);
  const accessibilityLabel = [
    t(`technology.card_accessible_${status}`, {
      technology: t(technology.name_key),
      level: technology.level,
      max: technology.max_level,
    }),
    // Its time can be up before the server says so.
    ...(minutesLeft > 0
      ? [`${t('technology.finishes_in')} ${spokenDuration(minutesLeft * 60, t)}`]
      : []),
    ...requirements.map(({ text }) => text),
  ].join('. ');

  const level = `${technology.level}/${technology.max_level}`;
  const cornerSize = isLarge ? theme.spacing.xl : 20;
  const cornerIconSize = isLarge ? theme.spacing.lg : 12;
  const iconSize = isLarge ? theme.spacing['2xl'] : theme.spacing.xl;
  const requirement = {
    variant: isLarge ? 'heading' : 'caption',
    color: theme.color.text.secondary,
    // As large as a heading, but still a note.
    style: isLarge && { fontWeight: theme.typography.body.weight },
  } as const;

  const icon = (
    <MaterialCommunityIcons
      name={technologyIcon(technology)}
      size={iconSize}
      color={theme.color.text.secondary}
    />
  );
  const name = (
    <Text
      variant={isLarge ? 'title' : 'label'}
      // Lighter than its category's title, which is as large.
      style={isLarge && { fontWeight: theme.typography.label.weight }}
    >
      {t(technology.name_key)}
    </Text>
  );
  const hasDetails = finishTimestamp !== null || missing.length > 0;
  const details = (
    <>
      {finishTimestamp !== null && <Timer targetTimestamp={finishTimestamp} isLarge={isLarge} />}
      {requirements.map(({ code, text }) => (
        <Text key={code} {...requirement}>
          {text}
        </Text>
      ))}
    </>
  );

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      aria-selected={isSelected}
      // In the browser the line above says nothing on a button.
      aria-current={isSelected || undefined}
      accessibilityLabel={accessibilityLabel}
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
          gap: theme.spacing.xs,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: isLarge ? theme.spacing.md : theme.spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
          {isLarge ? (
            <>
              {icon}
              <View style={{ flex: 1, marginHorizontal: theme.spacing.xs }}>{name}</View>
            </>
          ) : (
            <View style={{ flex: 1, alignItems: 'flex-start' }}>{icon}</View>
          )}
          <Badge variant="neutral" label={level} textVariant={isLarge ? 'heading' : undefined} style={{ alignSelf: 'center' }} />
          {offersResearch && (
            // An icon's own line is taller than its glyph, and could grow the row.
            <View
              testID="technology-card-arrow"
              style={{
                width: cornerSize,
                height: cornerSize,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UpgradeArrow size={cornerSize} />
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

        {!isLarge && name}
        {isLarge && hasDetails ? (
          // Under the name, not under the icon.
          <View style={{ gap: theme.spacing.xs, marginLeft: iconSize + theme.spacing.sm }}>
            {details}
          </View>
        ) : (
          details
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
