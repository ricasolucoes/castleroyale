import React from 'react';
import { type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { Box } from './Box';
import { Text, type TextVariant } from './Text';

export interface BadgeProps {
  label: string;
  variant?: 'neutral' | 'success' | 'warning' | 'danger';
  /** One size up, on a tablet. */
  isLarge?: boolean;
  /** Replaces the size `isLarge` chooses, to match the text beside it. */
  textVariant?: TextVariant | undefined;
  style?: ViewStyle;
}

/**
 * One surface and one text colour for every variant; the outline carries the
 * status. Filling the badge with the status colour cannot work with this
 * palette: on the dark `danger` no text token reaches 4.5:1, and on the light
 * `success` `text.inverse` stops at 4.42:1. `badge-contrast.test.tsx` holds
 * every variant to AA in both themes.
 */
export function Badge({ label, variant = 'neutral', isLarge = false, textVariant, style }: BadgeProps) {
  const theme = useTheme();

  const getBorderColor = () => {
    switch (variant) {
      case 'success':
        return theme.color.success;
      case 'warning':
        return theme.color.warning;
      case 'danger':
        return theme.color.danger;
      case 'neutral':
      default:
        return theme.color.border.strong;
    }
  };

  return (
    <Box
      px="sm"
      py="xs"
      borderRadius="sm"
      style={[
        {
          backgroundColor: theme.color.surface.overlay,
          borderWidth: 1,
          borderColor: getBorderColor(),
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text variant={textVariant ?? (isLarge ? 'numeric' : 'caption')} color={theme.color.text.primary}>
        {label}
      </Text>
    </Box>
  );
}
