import { useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Construction } from '@castleroyale/contracts';

import { breakLines } from '@/features/city/rendering/caption';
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
  /** `findButton` gives what was pressed, or nothing once it is gone from the strip. */
  onSelectSlot: (slot: string, findButton: () => View | null | undefined) => void;
};

/**
 * Occupancy of the city's build queue at a glance, and a way back to whatever is
 * building. The grid's per-tile `Timer` already gives exact remaining time — the
 * strip's job is "how full is the queue, and take me there", so its pips carry a
 * progress bar and a percentage when space permits.
 *
 * An opaque band in the screen's flow: it takes its height from the scene
 * instead of covering plots. The pips share the row's width so a busy one has
 * room for the building's name; on a phone that puts the title on its own line. On a
 * tablet the title stays beside them, over its count, or its larger text would take
 * the width the names need.
 *
 * A pip writes the building's short name (`building_captions.*`) when a word of the full
 * one would reach its edges. On a tablet the pips go one size up while every name in them
 * still has one line.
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
  const { width: windowWidth, fontScale } = useWindowDimensions();
  // The whole band until it is measured, which on a phone it already is.
  const hintButton = useRef<View>(null);
  const pips = useRef(new Map<string, View>());
  const [measuredRow, setMeasuredRow] = useState(0);
  const iconSize = theme.spacing[isTablet ? 'xl' : 'lg'];

  // Re-render at the same 1 Hz cadence, and with the same "plain update, no
  // animated roll" policy, that `Timer.tsx` already uses.
  const nowMs = useTickingNow(constructions.length > 0);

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

  const pipBasis = theme.spacing['3xl'] + theme.spacing.xl;
  const pipGap = theme.spacing.xs;
  const rowWidth = measuredRow || windowWidth - theme.spacing.sm * 2;
  const pipsAcross = Math.min(
    queueLimit,
    Math.max(1, Math.floor((rowWidth + pipGap) / (pipBasis + pipGap))),
  );
  // Inside the borders.
  const pipRoom = (rowWidth - pipGap * (pipsAcross - 1)) / pipsAcross - 2;
  /** On one line and clear of the edges, by the space that is measured after the text. */
  const fits = (text: string, variant: 'caption' | 'body' | 'heading') =>
    breakLines([text, ''], theme.typography[variant].size * fontScale, pipRoom).length === 1;
  const nameOf = (code: string, variant: 'caption' | 'body' | 'heading') => {
    const nameKey = nameKeyForBuildingCode(code);
    if (nameKey === null) return null;
    const full = t(nameKey);
    if (full.split(' ').every((word) => fits(word, variant))) return full;
    // `t` echoes a missing key.
    const shortKey = `building_captions.${code}`;
    const short = t(shortKey);
    return short === shortKey ? full : short;
  };
  const isPipLarge =
    isTablet &&
    fits(t('city.queue_slot_free_caption'), 'heading') &&
    constructions.every(({ building_code: code }) => {
      const name = nameOf(code, 'body');
      return name === null || fits(name, 'heading');
    });
  const pipText = isPipLarge ? 'heading' : smallText;
  // Reserve a stable width for two digits and the percent sign at any font scale.
  const showPercent = pipRoom >= iconSize * 2 + theme.typography[smallText].size * fontScale * 3;
  // Larger, never bolder: these are captions, beside a title.
  const pipWeight = { fontWeight: theme.typography.body.weight };

  const pipStyle = {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: pipBasis,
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
        onLayout={(event) => setMeasuredRow(event.nativeEvent.layout.width)}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: theme.spacing['3xl'] * 8,
          gap: pipGap,
        }}
      >
        {isIdle && closest !== null && (
          <Pressable
            ref={hintButton}
            testID="city-queue-hint"
            accessibilityRole="button"
            accessibilityLabel={shortfallLabel(closest, t, locale)}
            onPress={() => onSelectSlot(closest.id, () => hintButton.current)}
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
                <Text variant={pipText} color={theme.color.text.secondary} style={pipWeight}>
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
          const name = nameOf(construction.building_code, smallText);
          const reading = percent >= 0 && percent < 100 ? Math.floor(percent) : null;

          return (
            <Pressable
              key={construction.building_code}
              ref={(pip) => {
                if (pip) pips.current.set(construction.building_code, pip);
                else pips.current.delete(construction.building_code);
              }}
              accessibilityRole="button"
              accessibilityValue={reading === null ? undefined : { text: `${reading}%` }}
              accessibilityLabel={t('city.queue_slot_accessible', {
                building: nameKey === null ? construction.building_code : t(nameKey),
              })}
              onPress={() => {
                const slot = slotForBuildingCode(construction.building_code);
                if (slot === null) return;
                onSelectSlot(slot, () => pips.current.get(construction.building_code));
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
                {showPercent && reading !== null && (
                  <Text variant={smallText} style={{ fontVariant: ['tabular-nums'] }}>
                    {reading}%
                  </Text>
                )}
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={iconSize}
                  color={theme.color.text.secondary}
                />
              </View>
              {name !== null && (
                <Text variant={pipText} style={{ textAlign: 'center', ...pipWeight }}>
                  {name}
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
