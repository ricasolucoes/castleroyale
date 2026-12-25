import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { MilitaryData } from '@castleroyale/contracts';

import { Card } from '@/shared/components/Card';
import { FittedArt, type Artwork } from '@/shared/components/FittedArt';
import { RowList } from '@/shared/components/RowList';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { Text } from '@/shared/components/Text';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

const GUARD: Artwork = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  source: require('../../../../assets/game/royal-guard.png'),
  width: 1024,
  height: 1536,
  drawing: { left: 94, top: 16, right: 974, bottom: 1520 },
};

/**
 * On a tablet the guard takes the height the numbers leave, standing on the power and
 * the troops, which share the width at the end of the screen. With larger system text
 * they go one under the other, because eight digits no longer fit half of it and would
 * break in the middle.
 */
export function Garrison({ military }: { military: MilitaryData }) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  const hasLargeText = useWindowDimensions().fontScale > 1;
  const display = theme.typography.display;
  const styles = StyleSheet.create({
    summary: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
    columns: { flexDirection: 'row', gap: theme.spacing.lg },
    column: { flex: 1, gap: theme.spacing.sm },
    stacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
    // As tall as the lone unit beside it, but never stretched along a list of them.
    powerCard: { flexGrow: 1, justifyContent: 'center', gap: theme.spacing.xs },
    // One and a half times the largest token, which phones already use here.
    power: isTablet
      ? { fontSize: display.size * 1.5, lineHeight: display.lineHeight * 1.5 }
      : {},
    supporting: { fontWeight: theme.typography.label.weight },
    copy: { flex: 1, gap: theme.spacing.xs },
    // The artwork is 2:3.
    guard: { width: theme.spacing['2xl'] * 2, height: theme.spacing['3xl'] * 2 },
    section: { gap: theme.spacing.sm },
    unit: {
      gap: isTablet ? theme.spacing.md : theme.spacing.xs,
      // The same side padding as the card above, so both texts start on one line.
      paddingHorizontal: theme.spacing.md,
      paddingVertical: isTablet ? theme.spacing.lg : theme.spacing.md,
    },
    // Stacked on a tablet, where the list has half the width.
    unitLine: isTablet
      ? { gap: theme.spacing.xs }
      : { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.md },
    unitLabel: isTablet ? {} : { flex: 1 },
  });

  const number = (value: number) => formatInteger(value, locale);
  // The API lists every unit of the catalogue, including the ones the city has none of.
  const units = military.units.filter((unit) => unit.quantity > 0);
  const city = t(military.city.name_key);
  const noTraining = t('military.no_training');

  if (units.length === 0) {
    return <SceneMessage tone="empty" title={t('military.empty', { city })} detail={noTraining} />;
  }

  // One size up on a tablet, but still the weight of supporting text.
  const smallVariant = isTablet ? 'heading' : 'label';
  const powerValue = (
    <>
      <Text variant="display" style={styles.power}>{number(military.total_power)}</Text>
      <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
        {t('military.garrison', { city })}
      </Text>
    </>
  );

  const troops = (
    <>
      <Text accessibilityRole="header" variant={isTablet ? 'title' : 'heading'}>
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
          const unitPower =
            units.length === 1
              ? t('military.power_each', { power: number(unit.power_per_unit) })
              : t('military.unit_power', { power: number(unit.total_power) });

          const nameText = (
            <Text variant={isTablet ? 'title' : 'heading'} style={styles.unitLabel}>
              {name}
            </Text>
          );
          const classText = (
            <Text
              variant={smallVariant}
              color={theme.color.text.secondary}
              style={[styles.supporting, styles.unitLabel]}
            >
              {unitClass}
            </Text>
          );
          const quantityText = <Text variant={isTablet ? 'title' : 'numeric'}>{quantity}</Text>;
          const powerText = (
            <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
              {unitPower}
            </Text>
          );

          return (
            <View
              key={unit.code}
              accessible
              role="listitem"
              aria-label={[name, unitClass, quantity, unitPower].join(', ')}
              style={styles.unit}
            >
              {/* Label and count side by side on a phone; on a tablet, one pair under the other. */}
              <View style={styles.unitLine}>
                {nameText}
                {isTablet ? classText : quantityText}
              </View>
              <View style={styles.unitLine}>
                {isTablet ? quantityText : classText}
                {powerText}
              </View>
            </View>
          );
        })}
      </RowList>
    </>
  );

  const note = (
    <Text
      variant={isTablet ? 'body' : 'label'}
      color={theme.color.text.secondary}
      style={styles.supporting}
    >
      {noTraining}
    </Text>
  );

  if (!isTablet) {
    return (
      <>
        <Card style={styles.summary}>
          <View accessible style={styles.copy}>
            <Text variant="label" color={theme.color.text.secondary} style={styles.supporting}>
              {t('military.power')}
            </Text>
            {powerValue}
          </View>
          <Image aria-hidden source={GUARD.source} resizeMode="contain" style={styles.guard} />
        </Card>
        <View style={styles.section}>
          {troops}
          {note}
        </View>
      </>
    );
  }

  return (
    <>
      <FittedArt testID="garrison-guard" art={GUARD} isStanding />
      <View style={styles.section}>
        <View
          testID="garrison-columns"
          style={[
            styles.columns,
            units.length > 1 && { alignItems: 'flex-start' },
            hasLargeText && { flexDirection: 'column', alignItems: 'stretch' },
          ]}
        >
          <View accessible style={[styles.column, hasLargeText && styles.stacked]}>
            <Text variant="title">{t('military.power')}</Text>
            <Card style={styles.powerCard}>{powerValue}</Card>
          </View>
          <View style={[styles.column, hasLargeText && styles.stacked]}>{troops}</View>
        </View>
        {note}
      </View>
    </>
  );
}
