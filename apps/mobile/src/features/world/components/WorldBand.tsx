import { useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** What is said about the terrain on screen. */
export type WorldBandNote = 'sync_working' | 'sync_stale';

export type WorldBandProps = {
  /** Null until the world answers: unseen, the band holds its place, so the map does not move. */
  worldName: string | null;
  city: { x: number; y: number } | null;
  note: WorldBandNote | null;
};

/**
 * Which world this is and where the player's city stands. In the screen's flow, right above
 * the map: whatever it covered there would be a tile nobody could see.
 *
 * A note takes the place of the name, the one thing here that never changes. All three are
 * laid out one over the other and only one is seen, so the band is always as tall as the
 * tallest of them and the map stays still when a note comes or goes. Enlarged text that no
 * longer fits beside the city sends the city to a second line.
 */
export function WorldBand({ worldName, city, note }: WorldBandProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const { fontScale } = useWindowDimensions();
  // Holds the longest note on one line in the three languages.
  const minNameWidth = theme.spacing['3xl'] * (isTablet ? 4 : 3) * fontScale;

  const nameVariant = isTablet ? 'heading' : 'label';
  const detailVariant = isTablet ? 'body' : 'caption';

  const lines = [
    { key: 'name', text: worldName ?? ' ', variant: nameVariant, color: theme.color.text.primary },
    {
      key: 'sync_working',
      text: t('world.sync_working'),
      variant: detailVariant,
      color: theme.color.text.secondary,
    },
    {
      key: 'sync_stale',
      text: t('world.sync_stale'),
      variant: detailVariant,
      color: theme.color.warning,
    },
  ] as const;
  const shown = note ?? 'name';

  return (
    <View
      testID="world-band"
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        backgroundColor: worldName === null ? theme.color.bg.sunken : theme.color.hud.panel,
        borderBottomWidth: 1,
        borderBottomColor: worldName === null ? theme.color.bg.sunken : theme.color.hud.edge,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: minNameWidth,
        }}
      >
        {lines.map(({ key, text, variant, color }, index) => (
          <View
            key={key}
            testID={`world-band-${key}`}
            aria-hidden={key !== shown}
            style={{
              width: '100%',
              opacity: key === shown ? 1 : 0,
              ...(index > 0 && { marginLeft: '-100%' }),
            }}
          >
            <Text variant={variant} color={color}>
              {text}
            </Text>
          </View>
        ))}
      </View>
      {city && (
        <View
          testID="world-home-coordinates"
          style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, maxWidth: '100%' }}
        >
          <MaterialCommunityIcons
            aria-hidden
            name="crown"
            size={theme.typography[detailVariant].size}
            color={theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold}
          />
          <Text
            variant={detailVariant}
            color={theme.color.text.primary}
            style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}
          >
            {t('world.your_city_at', city)}
          </Text>
        </View>
      )}
    </View>
  );
}
