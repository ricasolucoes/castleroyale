import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type WorldArtLinkProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
  onPress: () => void;
};

/**
 * Opens the illustrations. Quieter than a `Button` because it is no part of
 * playing the map: a plate with no outline.
 */
export function WorldArtLink({ ref, onPress }: WorldArtLinkProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={t('world.art_open')}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: theme.minTouchTarget,
        minHeight: theme.minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: theme.spacing.md,
        paddingRight: theme.spacing.sm,
        borderRadius: theme.radius.md,
        backgroundColor: theme.color.hud.panel,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text variant={isTablet ? 'body' : 'caption'} color={theme.color.text.primary}>
        {t('world.art_open')}
      </Text>
      <MaterialCommunityIcons
        aria-hidden
        name="chevron-right"
        size={theme.spacing[isTablet ? 'xl' : 'lg']}
        color={theme.color.text.primary}
      />
    </Pressable>
  );
}
