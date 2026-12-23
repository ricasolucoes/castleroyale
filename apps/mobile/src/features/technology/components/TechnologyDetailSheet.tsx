import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, ResourceBundle, Technology, TechnologyEffect } from '@castleroyale/contracts';

import { ApiError } from '@/api/client';
import { useResearchTechnology } from '@/features/technology/api/useResearchTechnology';
import { ActionError } from '@/shared/components/ActionError';
import { Badge } from '@/shared/components/Badge';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { DetailRow } from '@/shared/components/DetailRow';
import { LabelledTimer } from '@/shared/components/LabelledTimer';
import { SheetContent } from '@/shared/components/SheetContent';
import { Text } from '@/shared/components/Text';
import { missingResources, UpgradeDetails } from '@/shared/components/UpgradeDetails';
import { useTheme } from '@/theme';
import { useTranslation, type TranslateFn } from '@/i18n/useTranslation';

export type TechnologyDetailSheetProps = {
  technology: Technology | null;
  /** Resolves any code (this technology's own prerequisites) to its full record. */
  technologyByCode: Map<string, Technology>;
  activeResearch: ActiveResearch | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /** `city.resources.current` — the last server snapshot, never the ticked bar. */
  resources: ResourceBundle;
  open: boolean;
  onClose: () => void;
};

// Local on purpose, mirroring CitySlotDetailSheet's own `upgradeErrorKey`: a
// failed mutation, not a failed read, so the two will diverge before they merge.
function researchErrorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.generic';
}

/**
 * The effect row's sign convention (Flagged Assumption 1, resolved by 10-01):
 * a `multiply` effect's `value` is full permille, where 1000 is the identity
 * (1100 = +10%, 900 = -10%) — never the raw permille number. An `add` effect
 * renders its value directly with a sign.
 */
function formatEffect(effect: TechnologyEffect, t: TranslateFn): string {
  const key = `technology.effect_target.${effect.target.replace(/\./g, '_')}`;
  const label = t(key);

  if (effect.operation === 'multiply') {
    const percent = Math.round((effect.value - 1000) / 10);
    return `${percent >= 0 ? '+' : ''}${percent}% ${label}`;
  }

  return `${effect.value >= 0 ? '+' : ''}${effect.value} ${label}`;
}

/**
 * Directly extends the `BottomSheet` pattern `CitySlotDetailSheet` already
 * established — same component, unmodified, new content. Renders exactly one
 * of six CTA states, in 10-UI-SPEC.md §D's precedence order.
 */
export function TechnologyDetailSheet({
  technology,
  technologyByCode,
  activeResearch,
  clockSkewMs,
  resources,
  open,
  onClose,
}: TechnologyDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const research = useResearchTechnology();

  if (!open) return null;

  if (technology === null) {
    return (
      <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
        <SheetContent title={t('technology.tree_title')} onClose={onClose}>
          {null}
        </SheetContent>
      </BottomSheet>
    );
  }

  const isMax = technology.level >= technology.max_level;
  const isThisTechActive = activeResearch?.technology_code === technology.code;
  const isIdle = !isMax && !isThisTechActive;
  const isLocked = technology.prerequisites.some(
    (prerequisite) => (technologyByCode.get(prerequisite.code)?.level ?? 0) < prerequisite.level,
  );
  const busyElsewhere = activeResearch !== null && !isThisTechActive;
  const nextLevel = technology.next_level ?? null;
  const missing = nextLevel ? missingResources(nextLevel.cost, resources) : {};
  const affordable = Object.keys(missing).length === 0;

  const finishTimestamp = activeResearch
    ? Date.parse(activeResearch.finishes_at) + clockSkewMs
    : null;
  const activeTechnology = activeResearch
    ? technologyByCode.get(activeResearch.technology_code)
    : undefined;

  return (
    <BottomSheet accessibilityViewIsModal enablePanDownToClose onClose={onClose}>
      <SheetContent title={t(technology.name_key)} onClose={onClose}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: theme.spacing.sm,
          }}
        >
          <Text variant="label" color={theme.color.text.secondary}>
            {t('progression.level_of', { level: technology.level, max: technology.max_level })}
          </Text>
          {isMax && <Badge variant="success" label={t('technology.max_level')} />}
        </View>

        {!isIdle && <Text>{t(technology.description_key)}</Text>}

        {!isMax && isThisTechActive && activeResearch && finishTimestamp !== null && (
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="label">
              {t('technology.researching_to', { level: activeResearch.target_level })}
            </Text>
            <LabelledTimer label={t('technology.finishes_in')} targetTimestamp={finishTimestamp} />
          </View>
        )}

        {isIdle && nextLevel && (
          <UpgradeDetails
            nextLevel={technology.level + 1}
            effects={nextLevel.effects.map((effect) => formatEffect(effect, t))}
            cost={nextLevel.cost}
            missing={missing}
            durationSeconds={nextLevel.research_time_seconds}
          />
        )}

        {isIdle && technology.prerequisites.length > 0 && (
          <DetailRow label={t('progression.requires')}>
            {technology.prerequisites.map((prerequisite) => {
              const required = technologyByCode.get(prerequisite.code);
              const current = required?.level ?? 0;
              const name = required
                ? `${t(required.name_key)} · ${t(`technology.category_${required.category}`)}`
                : prerequisite.code;

              return (
                <View
                  key={prerequisite.code}
                  accessible
                  style={{ flexDirection: 'row', gap: theme.spacing.sm }}
                >
                  <MaterialCommunityIcons
                    name={current >= prerequisite.level ? 'check-circle-outline' : 'lock-outline'}
                    size={theme.spacing.lg}
                    color={theme.color.text.secondary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text variant="label">{name}</Text>
                    <Text variant="caption" color={theme.color.text.secondary}>
                      {t('technology.requirement_level', { required: prerequisite.level, current })}
                    </Text>
                  </View>
                </View>
              );
            })}
          </DetailRow>
        )}

        {isIdle && !isLocked && activeResearch && finishTimestamp !== null && (
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="label">
              {t('technology.busy_with', {
                technology: activeTechnology
                  ? t(activeTechnology.name_key)
                  : activeResearch.technology_code,
                level: activeResearch.target_level,
              })}
            </Text>
            <LabelledTimer
              label={t('technology.queue_free_in')}
              targetTimestamp={finishTimestamp}
            />
          </View>
        )}

        {isIdle && isLocked && (
          <Button variant="secondary" disabled title={t('technology.locked')} />
        )}
        {isIdle && !isLocked && busyElsewhere && (
          <Button variant="secondary" disabled title={t('technology.busy')} />
        )}
        {isIdle && !isLocked && !busyElsewhere && !affordable && (
          <Button variant="secondary" disabled title={t('technology.cannot_afford')} />
        )}
        {isIdle && !isLocked && !busyElsewhere && affordable && (
          <Button
            variant="primary"
            title={research.isPending ? t('technology.researching') : t('technology.research')}
            disabled={research.isPending}
            accessibilityLabel={t('technology.research_accessible', {
              technology: t(technology.name_key),
            })}
            onPress={() => research.mutate(technology.code)}
          />
        )}

        {research.error && <ActionError message={t(researchErrorKey(research.error))} />}
      </SheetContent>
    </BottomSheet>
  );
}
