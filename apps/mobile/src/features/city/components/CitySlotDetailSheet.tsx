import { Image, View } from 'react-native';
import { router } from 'expo-router';
import type { CitySlot, Construction, ResourceBundle } from '@castleroyale/contracts';

import { ApiError } from '@/api/client';
import { useUpgradeBuilding } from '@/features/city/api/useUpgradeBuilding';
import { getBuildingAsset } from '@/features/city/buildingAssets';
import { ActionError } from '@/shared/components/ActionError';
import { Badge } from '@/shared/components/Badge';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { LabelledTimer } from '@/shared/components/LabelledTimer';
import { SheetContent } from '@/shared/components/SheetContent';
import { Text } from '@/shared/components/Text';
import { missingResources, UpgradeDetails } from '@/shared/components/UpgradeDetails';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type CitySlotDetailSheetProps = {
  slot: CitySlot | null;
  construction: Construction | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /** cityQuery.data.resources.current — the last server snapshot, never the ticked bar. */
  resources: ResourceBundle;
  activeConstructions: number;
  queueLimit: number;
  open: boolean;
  onClose: () => void;
  onConstructionFinish: () => void;
};

// Local on purpose: city.tsx's twin describes a failed *read*, this one a failed
// *mutation*. They will diverge (retry affordances differ) before they merge.
function upgradeErrorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.generic';
}

export function CitySlotDetailSheet({
  slot,
  construction,
  clockSkewMs,
  resources,
  activeConstructions,
  queueLimit,
  open,
  onClose,
  onConstructionFinish,
}: CitySlotDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const upgrade = useUpgradeBuilding();

  if (!open) return null;

  const building = slot?.building ?? null;

  const artStyle = {
    width: theme.spacing['3xl'] * 3,
    height: theme.spacing['3xl'] * 2 + theme.spacing.md,
    borderRadius: theme.radius.md,
  };
  const introStyle = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.spacing.md,
  };

  if (building === null) {
    return (
      <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
        <SheetContent title={t('city.slot_empty')} onClose={onClose}>
          <View style={introStyle}>
            <Image
              accessibilityLabel={t('city.village_image_accessibility')}
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              source={require('../../../../assets/game/village-house.jpg')}
              resizeMode="cover"
              style={artStyle}
            />
            <Text style={{ flex: 1 }}>{t('city.slot_empty_hint')}</Text>
          </View>
        </SheetContent>
      </BottomSheet>
    );
  }

  const buildingAsset = getBuildingAsset(building.code, building.level);
  const isMax = building.level >= building.max_level;
  const isIdle = !isMax && construction === null;
  const missing = missingResources(building.next_level_cost, resources);
  const affordable = Object.keys(missing).length === 0;
  const queueFull = isIdle && activeConstructions >= queueLimit;

  return (
    <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
      <SheetContent title={t(building.name_key)} onClose={onClose}>
        <View style={introStyle}>
          {buildingAsset && (
            <Image
              accessibilityLabel={t('city.building_image_accessibility', {
                building: t(building.name_key),
              })}
              source={buildingAsset}
              resizeMode="contain"
              style={artStyle}
            />
          )}
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <Text variant="label">
              {t('progression.level_of', { level: building.level, max: building.max_level })}
            </Text>
            <Text variant="label" color={theme.color.text.secondary}>
              {t('city.slot_category', { category: t(`building.category_${building.category}`) })}
            </Text>
            {isMax && <Badge variant="success" label={t('building.max_level')} />}
          </View>
        </View>

        {construction && (
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="label">
              {t('building.upgrading_to', { level: construction.target_level })}
            </Text>
            <LabelledTimer
              label={t('city.construction_finish')}
              targetTimestamp={Date.parse(construction.finishes_at) + clockSkewMs}
              onFinish={onConstructionFinish}
            />
          </View>
        )}

        {isIdle && (
          <UpgradeDetails
            nextLevel={building.level + 1}
            cost={building.next_level_cost}
            missing={missing}
            durationSeconds={building.build_time_seconds}
          />
        )}

        {queueFull && <Button variant="secondary" disabled title={t('building.queue_full')} />}
        {isIdle && !queueFull && !affordable && (
          <Button variant="secondary" disabled title={t('building.cannot_afford')} />
        )}
        {isIdle && !queueFull && affordable && (
          <Button
            variant="primary"
            title={upgrade.isPending ? t('building.upgrading') : t('building.upgrade')}
            disabled={upgrade.isPending}
            accessibilityLabel={t('building.upgrade_accessible', {
              building: t(building.name_key),
            })}
            onPress={() => upgrade.mutate(building.code)}
          />
        )}

        {upgrade.error && <ActionError message={t(upgradeErrorKey(upgrade.error))} />}

        {building.code === 'academy' && (
          <Button
            variant="secondary"
            title={t('city.open_research')}
            onPress={() => router.push('/technology')}
          />
        )}
      </SheetContent>
    </BottomSheet>
  );
}
