import { useCallback, useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { BottomSheetHandle, type BottomSheetHandleProps } from '@gorhom/bottom-sheet';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, ResourceBundle, Technology, TechnologyEffect } from '@castleroyale/contracts';

import { useResearchTechnology } from '@/features/technology/api/useResearchTechnology';
import { ActionError } from '@/shared/components/ActionError';
import { Badge } from '@/shared/components/Badge';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { DetailRow } from '@/shared/components/DetailRow';
import { LabelledTimer } from '@/shared/components/LabelledTimer';
import { OrderButton } from '@/shared/components/OrderButton';
import { OrderProgress } from '@/shared/components/OrderProgress';
import { SheetColumns, SheetContent, SheetText } from '@/shared/components/SheetContent';
import { missingResources, UpgradeDetails } from '@/shared/components/UpgradeDetails';
import { researchState } from '@/features/technology/researchState';
import { useFailedAgain } from '@/shared/utils/useFailedAgain';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useOrder } from '@/shared/utils/useOrder';
import { useTheme } from '@/theme';
import { useTranslation, type TranslateFn } from '@/i18n/useTranslation';

import { sheetPictureSize, TechnologyPicture } from './TechnologyPicture';

export type TechnologyDetailSheetProps = {
  technology: Technology | null;
  /** Resolves any code (this technology's own prerequisites) to its full record. */
  technologyByCode: Map<string, Technology>;
  activeResearch: ActiveResearch | null;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  /** `city.resources.current` — the last server snapshot, never the ticked bar. Null before the first. */
  resources: ResourceBundle | null;
  open: boolean;
  isScreenReaderOn?: boolean;
  /** Reports how much of the screen the open sheet covers. */
  onHeightChange?: (height: number) => void;
  onClose: () => void;
};

/**
 * The effect row's sign convention (Flagged Assumption 1, resolved by 10-01):
 * a `multiply` effect's `value` is full permille, where 1000 is the identity
 * (1100 = +10%, 900 = -10%) — never the raw permille number. An `add` effect
 * renders its value directly with a sign.
 */
function formatEffect(effect: TechnologyEffect, t: TranslateFn): string {
  const key = `technology.effect_target.${effect.target.replace(/\./g, '_')}`;
  const isPercent = effect.operation === 'multiply';
  const change = isPercent ? Math.round((effect.value - 1000) / 10) : effect.value;
  const amount = `${change >= 0 ? '+' : ''}${change}${isPercent ? '%' : ''}`;

  return t('technology.effect', { amount, target: t(key) });
}

/**
 * Directly extends the `BottomSheet` pattern `CitySlotDetailSheet` already
 * established — same component, unmodified, new content. Renders exactly one
 * CTA state, in 10-UI-SPEC.md §D's precedence order, which `researchState` holds.
 */
export function TechnologyDetailSheet({
  technology,
  technologyByCode,
  activeResearch,
  clockSkewMs,
  resources,
  open,
  isScreenReaderOn = false,
  onHeightChange,
  onClose,
}: TechnologyDetailSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const { width, fontScale } = useWindowDimensions();
  const research = useResearchTechnology();
  const order = useOrder(research, open ? (technology?.code ?? null) : null);
  // Until a reading from after a failure is the one on screen, "Research" could repeat an
  // order that arrived. The cache can be a render ahead of the props.
  const isReread = research.trustedResearch === activeResearch;
  const [attempt, noteAttempt] = useFailedAgain(
    `${order.failure?.message} ${isReread}`,
    !research.isRereading && (research.trustedResearch === undefined || isReread),
  );

  // The library reports where the sheet opens, but not that its content changed
  // height under it. The sheet is its handle plus its content, so both are measured.
  const heights = useRef({ handle: 0, content: 0 });
  const measure = useCallback(
    (part: 'handle' | 'content', height: number) => {
      heights.current[part] = height;
      const { handle, content } = heights.current;
      if (handle > 0 && content > 0) onHeightChange?.(handle + content);
    },
    [onHeightChange],
  );
  const MeasuredHandle = useCallback(
    (props: BottomSheetHandleProps) => (
      <View onLayout={(event) => measure('handle', event.nativeEvent.layout.height)}>
        <BottomSheetHandle {...props} />
      </View>
    ),
    [measure],
  );
  useEffect(() => {
    // The next sheet has another height.
    if (!open) heights.current.content = 0;
  }, [open]);

  if (!open) return null;

  const sheet = {
    isScreenReaderOn,
    subject: technology?.code ?? null,
    enablePanDownToClose: true,
    onClose,
  };

  if (technology === null) {
    return (
      <BottomSheet {...sheet}>
        <SheetContent title={t('technology.tree_title')} onClose={onClose}>
          {null}
        </SheetContent>
      </BottomSheet>
    );
  }

  const state = researchState(technology, { technologyByCode, activeResearch, resources });
  const pictureSize = isTablet
    ? theme.spacing['3xl'] * 2 + theme.spacing['2xl']
    : sheetPictureSize(theme.spacing, width, fontScale);
  const isMax = state === 'max_level';
  const isThisTechActive = activeResearch?.technology_code === technology.code;
  const isIdle = !isMax && state !== 'under_research';
  // Once the tree shows it under research, "it may have arrived" is answered.
  const failure =
    order.failure?.outcome === 'unconfirmed' && isThisTechActive ? null : order.failure;
  const isInDoubt = failure?.outcome === 'unconfirmed' && !isReread;
  const isNotQueued = failure?.outcome === 'unconfirmed' && isReread;
  const nextLevel = technology.next_level ?? null;
  const missing = nextLevel && resources ? missingResources(nextLevel.cost, resources) : {};

  const finishTimestamp = activeResearch
    ? Date.parse(activeResearch.finishes_at) + clockSkewMs
    : null;
  const activeTechnology = activeResearch
    ? technologyByCode.get(activeResearch.technology_code)
    : undefined;

  return (
    <BottomSheet {...sheet} handleComponent={MeasuredHandle}>
      <View
        testID="technology-sheet-content"
        onLayout={(event) => measure('content', event.nativeEvent.layout.height)}
      >
        <SheetContent
          title={t(technology.name_key)}
          detail={t('progression.level_of', { level: technology.level, max: technology.max_level })}
          figure={pictureSize > 0 && <TechnologyPicture technology={technology} size={pictureSize} />}
          onClose={onClose}
        >
          <SheetColumns
            main={
              <>
                {isMax && <Badge isLarge={isTablet} variant="success" label={t('technology.max_level')} />}

                {!isIdle && <SheetText>{t(technology.description_key)}</SheetText>}

                {isIdle && nextLevel && (
                  <UpgradeDetails
                    nextLevel={technology.level + 1}
                    titleKey="technology.research_level"
                    effects={nextLevel.effects.map((effect) => formatEffect(effect, t))}
                    cost={nextLevel.cost}
                    missing={missing}
                    durationSeconds={nextLevel.research_time_seconds}
                  />
                )}
              </>
            }
            side={
              (!isMax || failure) && (
                <>
                  {!isMax && isThisTechActive && activeResearch && finishTimestamp !== null && (
                    <View style={{ gap: theme.spacing.xs }}>
                      <SheetText variant="label">
                        {t('technology.researching_to', { level: activeResearch.target_level })}
                      </SheetText>
                      <LabelledTimer label={t('technology.finishes_in')} targetTimestamp={finishTimestamp} />
                      <OrderProgress
                        order={activeResearch}
                        skew={clockSkewMs}
                        label={t('technology.researching_to', { level: activeResearch.target_level })}
                      />
                    </View>
                  )}

                  {isIdle && technology.prerequisites.length > 0 && (
                    <DetailRow label={t('progression.requires')}>
                      {technology.prerequisites.map((prerequisite) => {
                        const required = technologyByCode.get(prerequisite.code);
                        const current = required?.level ?? 0;
                        const name = required ? t(required.name_key) : prerequisite.code;
                        const level = t('technology.requirement_level', {
                          required: prerequisite.level,
                          current,
                        });

                        return (
                          <View
                            key={prerequisite.code}
                            accessible
                            accessibilityLabel={`${t('progression.requires')}: ${name}. ${level}`}
                            style={{ flexDirection: 'row', gap: theme.spacing.sm }}
                          >
                            <MaterialCommunityIcons
                              name={current >= prerequisite.level ? 'check-circle-outline' : 'lock-outline'}
                              size={theme.spacing[isTablet ? 'xl' : 'lg']}
                              color={theme.color.text.secondary}
                            />
                            <View style={{ flex: 1 }}>
                              <SheetText variant="label">{name}</SheetText>
                              <SheetText variant="caption" color={theme.color.text.secondary}>
                                {level}
                              </SheetText>
                            </View>
                          </View>
                        );
                      })}
                    </DetailRow>
                  )}

                  {state === 'busy' && activeResearch && finishTimestamp !== null && (
                    <View style={{ gap: theme.spacing.xs }}>
                      <SheetText variant="label">
                        {t('technology.busy_with', {
                          technology: activeTechnology
                            ? t(activeTechnology.name_key)
                            : activeResearch.technology_code,
                          level: activeResearch.target_level,
                        })}
                      </SheetText>
                      <LabelledTimer
                        label={t('technology.queue_free_in')}
                        targetTimestamp={finishTimestamp}
                      />
                      <OrderProgress
                        order={activeResearch}
                        skew={clockSkewMs}
                        label={activeTechnology ? t(activeTechnology.name_key) : activeResearch.technology_code}
                      />
                    </View>
                  )}

                  {failure && (
                    <ActionError
                      message={t(failure.message)}
                      detail={t(isNotQueued ? 'order.not_queued' : failure.detail)}
                      attempt={attempt}
                      isLarge={isTablet}
                    />
                  )}

                  {isNotQueued && activeResearch === null && (
                    // As the build queue has in its own sheet. A busy one is already named above.
                    <View
                      testID="sheet-queue"
                      accessible
                      accessibilityLabel={`${t('technology.tree_title')}. ${t('city.queue_slot_free')}`}
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: theme.spacing.sm,
                      }}
                    >
                      <SheetText variant="label">{t('technology.tree_title')}</SheetText>
                      <SheetText variant="label" color={theme.color.text.secondary}>
                        {t('city.queue_slot_free')}
                      </SheetText>
                    </View>
                  )}
                </>
              )
            }
            actions={
              isIdle && (
                <>
                  {state === 'locked' && (
                    <Button isLarge={isTablet} variant="secondary" disabled title={t('technology.locked')} />
                  )}
                  {state === 'busy' && (
                    <Button isLarge={isTablet} variant="secondary" disabled title={t('technology.busy')} />
                  )}
                  {state === 'cannot_afford' && (
                    <Button isLarge={isTablet} variant="secondary" disabled title={t('technology.cannot_afford')} />
                  )}
                  {(state === 'ready' || state === 'unknown_resources') && (
                    <OrderButton
                      variant="primary"
                      isOfflineExplained={failure?.cause === 'offline'}
                      // One button for both, so it keeps the keyboard focus.
                      {...(isInDoubt
                        ? {
                            title: t('order.check_queue'),
                            offlineReason: t('order.check_queue_offline'),
                            loading: research.isRereading,
                            onPress: () => {
                              noteAttempt();
                              research.reread();
                            },
                          }
                        : {
                            title: order.isPending
                              ? t('technology.researching')
                              : t('technology.research'),
                            offlineReason: t('technology.research_offline'),
                            disabled: state !== 'ready',
                            loading: order.isPending,
                            accessibilityLabel: t('technology.research_accessible', {
                              technology: t(technology.name_key),
                            }),
                            onPress: () => research.mutate(technology.code),
                          })}
                    />
                  )}
                </>
              )
            }
          />
        </SheetContent>
      </View>
    </BottomSheet>
  );
}
