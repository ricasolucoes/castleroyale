import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Construction } from '@castleroyale/contracts';

import { isUpgradeInvited, type IdleHint } from '@/features/city/upgradeState';
import { buildingIcon } from '@/shared/components/buildingIcons';
import { Text } from '@/shared/components/Text';
import { ShortfallNote, shortfallLabel, type Shortfall } from '@/shared/components/UpgradeDetails';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';
import { UpgradeArrow } from './UpgradeArrow';

export type ConstructionQueueStripProps = {
  constructions: Construction[];
  queueLimit: number;
  /** What to say in place of the pips while nothing is being built. */
  idleHint: IdleHint;
  /** The upgrade nearest to being paid for, said when `idleHint` is `cannot_afford`. */
  closestUpgrade: Shortfall | null;
  /** Resolves a building_code to the plot holding it, or null. Supplied by CityScene. */
  slotForBuildingCode: (code: string) => string | null;
  /** Resolves a building_code to its name_key, for the pip's accessibility label. */
  nameKeyForBuildingCode: (code: string) => string | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  onSelectSlot: (slot: string) => void;
};

/**
 * Occupancy of the city's build queue at a glance, and a way back to whatever is
 * building. The grid's per-tile `Timer` already gives exact remaining time — the
 * strip's job is "how full is the queue, and take me there", so its pips carry a
 * coarse progress bar rather than a second countdown.
 *
 * An opaque band in the screen's flow: it takes its height from the scene
 * instead of covering plots. The pips share the row's width so a busy one has
 * room for the building's name; on a phone that puts the title on its own line. On a
 * tablet the title stays beside them, over its count, or its larger text would take
 * the width the names need.
 *
 * With nothing under construction, a row of vacancies only repeats the title. One
 * sentence takes their place, in a row as tall as a pip, so the scene does not
 * move when the first order starts. When it names an upgrade, it is the button to it.
 */
export function ConstructionQueueStrip({
  constructions,
  queueLimit,
  idleHint,
  closestUpgrade,
  slotForBuildingCode,
  nameKeyForBuildingCode,
  clockSkewMs,
  onSelectSlot,
}: ConstructionQueueStripProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  const isOffline = useIsDeviceOffline();
  const smallText = isTablet ? 'body' : 'caption';
  const iconSize = theme.spacing[isTablet ? 'xl' : 'lg'];

  // Re-render at the same 1 Hz cadence, and with the same "plain update, no
  // animated roll" policy, that `Timer.tsx` already uses.
  const nowMs = useTickingNow(true);

  // Always true today. It guards a future world configured without a build
  // queue rather than assuming one can never exist.
  if (queueLimit <= 0) return null;

  const isIdle = constructions.length === 0;

  // Holds the icon and one line of the name.
  const rowHeight = isTablet ? theme.spacing['3xl'] + theme.spacing.sm : theme.minTouchTarget;

  const hintStyle = {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.spacing.sm,
    minHeight: rowHeight,
  };
  const hintIconSize = theme.spacing[isTablet ? '2xl' : 'xl'];
  const closest = idleHint === 'cannot_afford' ? closestUpgrade : null;
  // Only the invitation to tap depends on the connection: the rest is still true without it.
  const isInvited = isUpgradeInvited(idleHint, constructions.length);
  const needsConnection = isOffline && isInvited;

  const pipStyle = {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: theme.spacing['3xl'] + theme.spacing.xl,
    minHeight: rowHeight,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: 1,
    borderRadius: theme.radius.md,
  };

  return (
    <View
      testID="city-queue"
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: theme.spacing.lg,
        rowGap: theme.spacing.xs,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        backgroundColor: theme.color.hud.panel,
        borderTopWidth: 1,
        borderTopColor: theme.color.hud.edge,
      }}
    >
      <View
        style={
          !isTablet && {
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: theme.spacing.sm,
          }
        }
      >
        <Text variant={isTablet ? 'heading' : 'label'}>{t('city.queue_title')}</Text>
        <Text variant={smallText} color={theme.color.text.secondary}>
          {t('city.queue_slots', { active: constructions.length, max: queueLimit })}
        </Text>
      </View>

      <View
        accessibilityLabel={t('city.queue_accessibility', {
          active: constructions.length,
          max: queueLimit,
        })}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: theme.spacing['3xl'] * 8,
          gap: theme.spacing.xs,
        }}
      >
        {isIdle && closest !== null && (
          <Pressable
            testID="city-queue-hint"
            accessibilityRole="button"
            accessibilityLabel={shortfallLabel(closest, t, locale)}
            onPress={() => onSelectSlot(closest.id)}
            style={({ pressed }) => ({ ...hintStyle, opacity: pressed ? 0.75 : 1 })}
          >
            <View style={{ flex: 1 }}>
              <ShortfallNote {...closest} />
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={iconSize}
              color={theme.color.text.secondary}
              // Its glyph has air around it. The amounts keep that room at 320 pt.
              style={{ marginHorizontal: -theme.spacing.xs }}
            />
          </Pressable>
        )}
        {isIdle && closest === null && (
          <View testID="city-queue-hint" style={hintStyle}>
            {isInvited && !isOffline && <UpgradeArrow size={hintIconSize} />}
            {needsConnection && (
              <MaterialCommunityIcons
                aria-hidden
                name="cloud-off-outline"
                size={hintIconSize}
                color={theme.color.text.secondary}
              />
            )}
            <Text variant={isTablet ? 'heading' : 'label'} style={{ flex: 1 }}>
              {t(needsConnection ? 'building.upgrade_offline' : `city.queue_idle_${idleHint}`)}
            </Text>
          </View>
        )}
        {Array.from({ length: isIdle ? 0 : queueLimit }, (_, index) => {
          const construction = constructions[index];

          if (construction === undefined) {
            // The container already announces "N of M slots in use"; four more
            // VoiceOver nodes saying "queue slot available" would be noise.
            return (
              <View
                key={`empty-${index}`}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                // An outline with no fill: a vacancy, not a control.
                style={{
                  ...pipStyle,
                  borderStyle: 'dashed',
                  borderColor: theme.color.border.strong,
                }}
              >
                <Text variant={smallText} color={theme.color.text.secondary}>
                  {t('city.queue_slot_free_caption')}
                </Text>
              </View>
            );
          }

          const percent = progressPercent(
            construction.started_at,
            construction.finishes_at,
            nowMs,
            clockSkewMs,
          );

          const nameKey = nameKeyForBuildingCode(construction.building_code);

          return (
            <Pressable
              key={construction.building_code}
              accessibilityRole="button"
              accessibilityLabel={t('city.queue_slot_accessible', {
                building: nameKey === null ? construction.building_code : t(nameKey),
              })}
              onPress={() => {
                const slot = slotForBuildingCode(construction.building_code);
                if (slot !== null) onSelectSlot(slot);
              }}
              style={({ pressed }) => ({
                ...pipStyle,
                paddingTop: theme.spacing.xs / 2,
                paddingBottom: theme.spacing.xs,
                backgroundColor: theme.color.surface.raised,
                borderColor: theme.color.border.strong,
                overflow: 'hidden',
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  // An icon's own line is taller than its glyph, and would outgrow the row.
                  ...(isTablet && { height: iconSize }),
                }}
              >
                <MaterialCommunityIcons
                  name={buildingIcon(construction.building_code)}
                  size={iconSize}
                  color={theme.color.text.secondary}
                />
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={iconSize}
                  color={theme.color.text.secondary}
                />
              </View>
              {nameKey !== null && (
                <Text variant={smallText} style={{ textAlign: 'center' }}>
                  {t(nameKey)}
                </Text>
              )}
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: theme.spacing.xs,
                  borderRadius: theme.radius.full,
                  backgroundColor: theme.color.border.subtle,
                }}
              >
                <View
                  style={{
                    width: `${percent}%`,
                    height: '100%',
                    borderRadius: theme.radius.full,
                    backgroundColor: theme.color.accent.bronze,
                  }}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
