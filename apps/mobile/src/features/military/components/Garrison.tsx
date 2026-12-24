import { Image, StyleSheet, View } from 'react-native';
import type { MilitaryData } from '@castleroyale/contracts';

import { Card } from '@/shared/components/Card';
import { RowList } from '@/shared/components/RowList';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { Text } from '@/shared/components/Text';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export function Garrison({ military }: { military: MilitaryData }) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const styles = StyleSheet.create({
    summary: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
    copy: { flex: 1, gap: theme.spacing.xs },
    // The artwork is 2:3.
    guard: { width: theme.spacing['2xl'] * 2, height: theme.spacing['3xl'] * 2 },
    section: { gap: theme.spacing.sm },
    unit: { gap: theme.spacing.xs, padding: theme.spacing.md },
    unitLine: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.md },
    unitLabel: { flex: 1 },
  });

  const number = (value: number) => formatInteger(value, locale);
  // The API lists every unit of the catalogue, including the ones the city has none of.
  const units = military.units.filter((unit) => unit.quantity > 0);
  const city = t(military.city.name_key);
  const noTraining = t('military.no_training');

  if (units.length === 0) {
    return <SceneMessage tone="empty" title={t('military.empty', { city })} detail={noTraining} />;
  }

  return (
    <>
      <Card style={styles.summary}>
        <View accessible style={styles.copy}>
          <Text variant="label" color={theme.color.text.secondary}>
            {t('military.power')}
          </Text>
          <Text variant="display">{number(military.total_power)}</Text>
          <Text variant="label" color={theme.color.text.secondary}>
            {t('military.garrison', { city })}
          </Text>
        </View>
        <Image
          aria-hidden
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          source={require('../../../../assets/game/royal-guard.png')}
          resizeMode="contain"
          style={styles.guard}
        />
      </Card>

      <View style={styles.section}>
        <Text accessibilityRole="header" variant="heading">
          {t('military.units')}
        </Text>
        <RowList label={t('military.units')}>
          {units.map((unit) => {
            const name = t(unit.name_key);
            const unitClass = t(`military.class_${unit.unit_class}`);
            const quantity =
              unit.quantity === 1
                ? t('military.unit_count_one')
                : t('military.unit_count', { quantity: number(unit.quantity) });
            // A lone unit's total is the military power right above, so its row
            // shows where that number comes from instead of repeating it.
            const power =
              units.length === 1
                ? t('military.power_each', { power: number(unit.power_per_unit) })
                : t('military.unit_power', { power: number(unit.total_power) });

            return (
              <View
                key={unit.code}
                accessible
                role="listitem"
                aria-label={[name, unitClass, quantity, power].join(', ')}
                style={styles.unit}
              >
                <View style={styles.unitLine}>
                  <Text variant="heading" style={styles.unitLabel}>
                    {name}
                  </Text>
                  <Text variant="numeric">{quantity}</Text>
                </View>
                <View style={styles.unitLine}>
                  <Text
                    variant="label"
                    color={theme.color.text.secondary}
                    style={styles.unitLabel}
                  >
                    {unitClass}
                  </Text>
                  <Text variant="label" color={theme.color.text.secondary}>
                    {power}
                  </Text>
                </View>
              </View>
            );
          })}
        </RowList>
        <Text variant="label" color={theme.color.text.secondary}>
          {noTraining}
        </Text>
      </View>
    </>
  );
}
