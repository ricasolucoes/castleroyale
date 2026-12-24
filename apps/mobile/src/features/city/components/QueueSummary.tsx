import { View } from 'react-native';

import { SheetText } from '@/shared/components/SheetContent';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type QueueSummaryProps = {
  activeConstructions: number;
  queueLimit: number;
  /** Translation key of each building under construction. */
  nameKeys: string[];
};

/** The build queue in words, for a sheet that covers `ConstructionQueueStrip`. */
export function QueueSummary({ activeConstructions, queueLimit, nameKeys }: QueueSummaryProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const slots = { active: activeConstructions, max: queueLimit };
  const names = nameKeys.map((key) => t(key));

  if (queueLimit <= 0) return null;

  return (
    <View
      testID="sheet-queue"
      accessible
      // Not a live region: the alert above it already spoke, and sends the player here.
      accessibilityLabel={[
        t('city.queue_accessibility', slots),
        ...names.map((building) => t('city.queue_slot_accessible', { building })),
      ].join('. ')}
      style={{ gap: theme.spacing.xs }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: theme.spacing.sm,
        }}
      >
        <SheetText variant="label">{t('city.queue_title')}</SheetText>
        <SheetText variant="label" color={theme.color.text.secondary}>
          {t('city.queue_slots', slots)}
        </SheetText>
      </View>
      {names.length > 0 && <SheetText variant="label">{names.join(' · ')}</SheetText>}
    </View>
  );
}
