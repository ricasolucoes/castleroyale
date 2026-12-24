import { Image, PixelRatio, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import type { MilitaryData } from '@castleroyale/contracts';

import { Card } from '@/shared/components/Card';
import { RowList } from '@/shared/components/RowList';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { Text } from '@/shared/components/Text';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** The artwork's own size, in pixels. */
const GUARD = { width: 1024, height: 1536 };

/**
 * On a tablet the guard stands beside the numbers, as tall as the column and half
 * the window allow, and a troop's name stays close to its count.
 */
export function Garrison({ military }: { military: MilitaryData }) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  const window = useWindowDimensions();
  const display = theme.typography.display;
  const styles = StyleSheet.create({
    summary: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
    columns: { flexDirection: 'row', gap: theme.spacing.xl },
    // Five to four: the narrowest tablet still holds eight digits on one line.
    numbers: { flex: 5, gap: theme.spacing.xl },
    portrait: { flex: 4, alignItems: 'center' },
    portraitFrame: {
      width: '100%',
      aspectRatio: GUARD.width / GUARD.height,
      // Never past the artwork's own pixels.
      maxWidth: Math.min(
        ((window.height / 2) * GUARD.width) / GUARD.height,
        GUARD.width / PixelRatio.get(),
      ),
    },
    portraitImage: { width: '100%', height: '100%' },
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
      gap: theme.spacing.xs,
      // The same side padding as the card above, so both texts start on one line.
      paddingHorizontal: theme.spacing.md,
      paddingVertical: isTablet ? theme.spacing.lg : theme.spacing.md,
    },
    unitLine: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.md },
    unitLabel: { flex: 1 },
    // A long count wraps on the narrowest tablet.
    quantity: isTablet ? { textAlign: 'right' } : {},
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
  const guard = (style: ImageStyle) => (
    <Image
      aria-hidden
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source={require('../../../../assets/game/royal-guard.png')}
      resizeMode="contain"
      style={style}
    />
  );

  const numbers = (
    <>
      <Card style={styles.summary}>
        <View accessible style={styles.copy}>
          <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
            {t('military.power')}
          </Text>
          <Text variant="display" style={styles.power}>{number(military.total_power)}</Text>
          <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
            {t('military.garrison', { city })}
          </Text>
        </View>
        {!isTablet && guard(styles.guard)}
      </Card>

      <View style={styles.section}>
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
                  <Text variant={isTablet ? 'title' : 'heading'} style={styles.unitLabel}>
                    {name}
                  </Text>
                  <Text variant={isTablet ? 'title' : 'numeric'} style={styles.quantity}>
                    {quantity}
                  </Text>
                </View>
                <View style={styles.unitLine}>
                  <Text
                    variant={smallVariant}
                    color={theme.color.text.secondary}
                    style={[styles.supporting, styles.unitLabel]}
                  >
                    {unitClass}
                  </Text>
                  <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
                    {power}
                  </Text>
                </View>
              </View>
            );
          })}
        </RowList>
        <Text variant={smallVariant} color={theme.color.text.secondary} style={styles.supporting}>
          {noTraining}
        </Text>
      </View>
    </>
  );

  if (!isTablet) return numbers;

  return (
    <View testID="garrison-columns" style={styles.columns}>
      <View style={styles.numbers}>{numbers}</View>
      <View style={styles.portrait}>
        <View testID="garrison-guard" style={styles.portraitFrame}>
          {guard(styles.portraitImage)}
        </View>
      </View>
    </View>
  );
}
