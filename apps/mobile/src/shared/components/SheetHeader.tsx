import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { SheetTitle } from '@/shared/components/SheetTitle';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type SheetHeaderProps = {
  title: string;
  /** One short fact about the title, right under it. */
  detail?: string | null;
  /** A picture of it, before the title. */
  figure?: ReactNode;
  onClose: () => void;
};

/** What a detail sheet is about, and the way out of it. */
export function SheetHeader({ title, detail, figure, onClose }: SheetHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      {figure}
      <View style={{ flex: 1 }}>
        <SheetTitle title={title} variant={isTablet ? 'title' : 'heading'} />
        {detail && (
          <Text variant={isTablet ? 'heading' : 'label'} color={theme.color.text.secondary}>
            {detail}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={({ pressed }) => ({
          width: theme.minTouchTarget,
          height: theme.minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
          // The icon, not its touch area, lines up with the content's edge.
          marginRight: -theme.spacing.sm,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <MaterialCommunityIcons
          aria-hidden
          name="close"
          size={theme.spacing[isTablet ? '2xl' : 'xl']}
          color={theme.color.text.secondary}
        />
      </Pressable>
    </View>
  );
}
