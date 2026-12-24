import React, { type ComponentProps } from 'react';
import { Pressable, type PressableProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { Box } from './Box';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  style?: ViewStyle;
  ref?: ComponentProps<typeof Pressable>['ref'];
}

/**
 * `secondary` has a surface close to the screen's own, so its outline is what
 * makes it a button: `border.*` stays under 3:1 there, `text.secondary` does not.
 *
 * `danger` is an outline on a neutral surface, like `Badge`: no text token
 * reaches 4.5:1 on the dark `danger` fill. Disabled drops the variant's colour
 * for a sunken surface with secondary text, so it never reads as pressable.
 * `button-states.test.tsx` holds both to AA in both themes.
 */
export function Button({
  title,
  variant = 'primary',
  style,
  disabled,
  accessibilityState,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  const getColors = () => {
    if (isDisabled) {
      return {
        background: theme.color.bg.sunken,
        border: theme.color.border.subtle,
        text: theme.color.text.secondary,
      };
    }
    switch (variant) {
      case 'danger':
        return {
          background: theme.color.surface.raised,
          border: theme.color.danger,
          text: theme.color.text.primary,
        };
      case 'secondary':
        return {
          background: theme.color.surface.raised,
          border: theme.color.text.secondary,
          text: theme.color.text.primary,
        };
      case 'primary':
      default:
        return {
          background: theme.color.accent.bronze,
          border: theme.color.accent.bronze,
          text: theme.color.text.inverse,
        };
    }
  };

  const colors = getColors();

  return (
    <Pressable
      accessibilityRole="button"
      style={style}
      {...rest}
      disabled={isDisabled}
      accessibilityState={{ ...accessibilityState, disabled: isDisabled }}
    >
      {({ pressed }) => (
        <Box
          px="lg"
          py="md"
          borderRadius="md"
          style={{
            minHeight: theme.minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed && !isDisabled ? 0.8 : 1,
          }}
        >
          <Text variant="label" color={colors.text}>
            {title}
          </Text>
        </Box>
      )}
    </Pressable>
  );
}
