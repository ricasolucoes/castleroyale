import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Construction } from '@castleroyale/contracts';

import { buildingIcon } from '@/shared/components/buildingIcons';
import { Text } from '@/shared/components/Text';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type ConstructionQueueStripProps = {
  constructions: Construction[];
  queueLimit: number;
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
 * An opaque band in the screen's flow, one pip tall: it takes its height from
 * the scene instead of covering plots, and it wraps when the text needs room.
 */
export function ConstructionQueueStrip({
  constructions,
  queueLimit,
  slotForBuildingCode,
  nameKeyForBuildingCode,
  clockSkewMs,
  onSelectSlot,
}: ConstructionQueueStripProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  // Re-render at the same 1 Hz cadence, and with the same "plain update, no
  // animated roll" policy, that `Timer.tsx` already uses.
  const nowMs = useTickingNow(true);

  // Always true today. It guards a future world configured without a build
  // queue rather than assuming one can never exist.
  if (queueLimit <= 0) return null;

  return (
    <View
      testID="city-queue"
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.xs,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        backgroundColor: theme.color.hud.panel,
        borderTopWidth: 1,
        borderTopColor: theme.color.hud.edge,
      }}
    >
      <View>
        <Text variant="label">{t('city.queue_title')}</Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {t('city.queue_slots', { active: constructions.length, max: queueLimit })}
        </Text>
      </View>

      <View
        accessibilityLabel={t('city.queue_accessibility', {
          active: constructions.length,
          max: queueLimit,
        })}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}
      >
        {Array.from({ length: queueLimit }, (_, index) => {
          const construction = constructions[index];

          if (construction === undefined) {
            // The container already announces "N of M slots in use"; four more
            // VoiceOver nodes saying "queue slot available" would be noise.
            return (
              <View
                key={`empty-${index}`}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  width: theme.minTouchTarget,
                  height: theme.minTouchTarget,
                  backgroundColor: theme.color.bg.sunken,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: theme.color.border.subtle,
                  borderRadius: theme.radius.md,
                }}
              />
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
              style={{
                width: theme.minTouchTarget,
                height: theme.minTouchTarget,
                backgroundColor: theme.color.surface.raised,
                borderWidth: 1,
                borderColor: theme.color.border.strong,
                borderRadius: theme.radius.md,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <MaterialCommunityIcons
                name={buildingIcon(construction.building_code)}
                size={theme.spacing.lg}
                color={theme.color.text.secondary}
              />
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
