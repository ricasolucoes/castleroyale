import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { CitySlot, Construction, ResourceBundle } from '@castleroyale/contracts';

import { useUpgradeBuilding } from '@/features/city/api/useUpgradeBuilding';
import { getBuildingAsset } from '@/features/city/buildingAssets';
import { upgradeState } from '@/features/city/upgradeState';
import { BuildingPicture } from './CitySlot';
import { QueueSummary } from './QueueSummary';
import { ActionError } from '@/shared/components/ActionError';
import { Badge } from '@/shared/components/Badge';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { WideDetailLabels } from '@/shared/components/DetailRow';
import { LabelledTimer } from '@/shared/components/LabelledTimer';
import { OrderProgress } from '@/shared/components/OrderProgress';
import { OrderButton } from '@/shared/components/OrderButton';
import { SheetColumns, SheetContent, SheetText } from '@/shared/components/SheetContent';
import { missingResources, UpgradeDetails } from '@/shared/components/UpgradeDetails';
import { useFailedAgain } from '@/shared/utils/useFailedAgain';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useOrder } from '@/shared/utils/useOrder';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type CitySlotDetailSheetProps = {
  slot: CitySlot | null;
  construction: Construction | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /** When the snapshot behind these props arrived. Without it, no order in doubt is settled. */
  receivedAt?: number;
  /** cityQuery.data.resources.current — the last server snapshot, never the ticked bar. */
  resources: ResourceBundle;
  activeConstructions: number;
  /** Translation key of each building under construction. */
  constructionNameKeys?: string[];
  queueLimit: number;
  /** When the first of the constructions under way ends, in device epoch ms. */
  queueFreeAt?: number | null;
  open: boolean;
  isScreenReaderOn?: boolean;
  onClose: () => void;
  onConstructionFinish: () => void;
};

/**
 * The ground's width behind the picture, over the picture's own: the paving is as
 * large there as in the city, where four plots share it.
 */
const GROUND_SCALE = 4;

export function CitySlotDetailSheet({
  slot,
  construction,
  clockSkewMs,
  receivedAt,
  resources,
  activeConstructions,
  constructionNameKeys = [],
  queueLimit,
  queueFreeAt = null,
  open,
  isScreenReaderOn = false,
  onClose,
  onConstructionFinish,
}: CitySlotDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const building = slot?.building ?? null;
  const upgrade = useUpgradeBuilding();
  const order = useOrder(upgrade, open ? (building?.code ?? null) : null);
  // The cache can be a render ahead of the props: both must be the same reading.
  const isReread = receivedAt !== undefined && receivedAt === upgrade.trustedCityAt;
  const [attempt, noteAttempt] = useFailedAgain(
    `${order.failure?.message} ${isReread}`,
    !upgrade.isRereading && (upgrade.trustedCityAt === null || isReread),
  );

  if (!open) return null;

  const sheet = {
    isScreenReaderOn,
    subject: slot?.slot ?? null,
    enablePanDownToClose: true,
    onClose,
  };

  if (building === null) {
    return (
      <BottomSheet {...sheet}>
        <SheetContent title={t('city.slot_empty')} onClose={onClose}>
          <SheetText>{t('city.slot_empty_hint')}</SheetText>
          <SheetText color={theme.color.text.secondary}>{t('city.slot_empty_next')}</SheetText>
        </SheetContent>
      </BottomSheet>
    );
  }

  const buildingAsset = getBuildingAsset(building.code, building.level);
  const phoneArtSize = theme.spacing['3xl'] * 2 + theme.spacing.xs;
  // Square, as every picture. On a tablet it never takes more than half the column:
  // the narrowest one has no room to spare.
  const artSize = isTablet
    ? {
        width: '50%' as const,
        maxWidth: theme.spacing['3xl'] * 3,
        height: 'auto' as const,
        aspectRatio: 1,
      }
    : { width: phoneArtSize, height: phoneArtSize };
  const introStyle = {
    flexDirection: 'row' as const,
    // The second column of a tablet starts at the top too.
    alignItems: isTablet ? ('flex-start' as const) : ('center' as const),
    gap: theme.spacing.md,
    // The close button already leaves room under the title. The height comes from there
    // and not from a crop: a tall building reaches the top of its file.
    ...(!isTablet && { marginTop: -theme.spacing.md, marginBottom: -theme.spacing.xs }),
  };
  const isMax = building.level >= building.max_level;
  const isIdle = !isMax && construction === null;
  const state = upgradeState(building, {
    isUnderConstruction: construction !== null,
    resources,
    activeConstructions,
    queueLimit,
  });
  const showsQueueTimer = state === 'queue_full' && queueFreeAt !== null;
  // Once the city shows the work under way, "it may have arrived" is answered.
  const failure =
    order.failure?.outcome === 'unconfirmed' && construction !== null ? null : order.failure;

  // Until it is read again, "Upgrade" could repeat an order that arrived.
  const isInDoubt = failure?.outcome === 'unconfirmed' && !isReread;
  // The sheet covers the queue strip, so what settles the doubt is shown here too.
  const isNotQueued = failure?.outcome === 'unconfirmed' && isReread;

  return (
    <BottomSheet {...sheet}>
      <SheetContent title={t(building.name_key)} onClose={onClose}>
        <SheetColumns
          main={
            <View style={introStyle}>
              {buildingAsset && (
                // The picture has no background of its own: it stands on the city's ground.
                <View
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={t('city.building_image_accessibility', {
                    building: t(building.name_key),
                  })}
                  style={[artSize, { borderRadius: theme.radius.md, overflow: 'hidden' }]}
                >
                  <Image
                    aria-hidden
                    // eslint-disable-next-line @typescript-eslint/no-require-imports
                    source={require('../../../../assets/city/city_ground_3d.jpg')}
                    resizeMode="cover"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: `${GROUND_SCALE * 100}%`,
                      height: `${GROUND_SCALE * 100}%`,
                    }}
                  />
                  <BuildingPicture
                    aria-hidden
                    source={buildingAsset}
                    isBuilding={construction !== null}
                    style={styles.art}
                  />
                </View>
              )}
              <View style={{ flex: 1, gap: theme.spacing.xs }}>
                <SheetText variant="label">
                  {t('progression.level_of', { level: building.level, max: building.max_level })}
                </SheetText>
                <SheetText variant="label" color={theme.color.text.secondary}>
                  {t('city.slot_category', { category: t(`building.category_${building.category}`) })}
                </SheetText>
                {isMax && <Badge isLarge={isTablet} variant="success" label={t('building.max_level')} />}
              </View>
            </View>
          }
          side={
            (!isMax || failure) && (
              <WideDetailLabels isOn={showsQueueTimer}>
                {construction && (
                  <View style={{ gap: theme.spacing.xs }}>
                    <SheetText variant="label">
                      {t('building.upgrading_to', { level: construction.target_level })}
                    </SheetText>
                    <LabelledTimer
                      label={t('city.construction_finish')}
                      targetTimestamp={Date.parse(construction.finishes_at) + clockSkewMs}
                      onFinish={onConstructionFinish}
                    />
                    <OrderProgress
                      order={construction}
                      skew={clockSkewMs}
                      label={t('building.upgrading_to', { level: construction.target_level })}
                    />
                  </View>
                )}

                {isIdle && (
                  <UpgradeDetails
                    nextLevel={building.level + 1}
                    cost={building.next_level_cost}
                    missing={missingResources(building.next_level_cost, resources)}
                    durationSeconds={building.build_time_seconds}
                  />
                )}

                {failure && (
                  <ActionError
                    message={t(failure.message)}
                    detail={t(isNotQueued ? 'order.not_queued' : failure.detail)}
                    attempt={attempt}
                    isLarge={isTablet}
                  />
                )}

                {isNotQueued && (
                  <QueueSummary
                    activeConstructions={activeConstructions}
                    queueLimit={queueLimit}
                    nameKeys={constructionNameKeys}
                  />
                )}

                {showsQueueTimer && (
                  <LabelledTimer
                    label={t('technology.queue_free_in')}
                    targetTimestamp={queueFreeAt}
                    onFinish={onConstructionFinish}
                  />
                )}
              </WideDetailLabels>
            )
          }
          actions={
            (isIdle || building.code === 'academy') && (
              <>
                {state === 'queue_full' && (
                  <Button isLarge={isTablet} variant="secondary" disabled title={t('building.queue_full')} />
                )}
                {state === 'cannot_afford' && (
                  <Button isLarge={isTablet} variant="secondary" disabled title={t('building.cannot_afford')} />
                )}
                {state === 'ready' && (
                  <OrderButton
                    variant="primary"
                    isOfflineExplained={failure?.cause === 'offline'}
                    // One button for both, so it keeps the keyboard focus.
                    {...(isInDoubt
                      ? {
                          title: t('order.check_queue'),
                          offlineReason: t('order.check_queue_offline'),
                          loading: upgrade.isRereading,
                          onPress: () => {
                            noteAttempt();
                            upgrade.reread();
                          },
                        }
                      : {
                          title: order.isPending ? t('building.upgrading') : t('building.upgrade'),
                          offlineReason: t('building.upgrade_offline'),
                          loading: order.isPending,
                          accessibilityLabel: t('building.upgrade_accessible', {
                            building: t(building.name_key),
                          }),
                          onPress: () => upgrade.mutate(building.code),
                        })}
                  />
                )}

                {building.code === 'academy' && (
                  <Button
                    isLarge={isTablet}
                    variant="secondary"
                    title={t('city.open_research')}
                    onPress={() => router.push('/technology')}
                  />
                )}
              </>
            )
          }
        />
      </SheetContent>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The explicit size beats the file's own, which a bundled image brings as a style.
  art: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});
