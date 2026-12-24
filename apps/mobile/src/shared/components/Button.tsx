import React, { useEffect, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  View,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Box } from './Box';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  /** This button's own action is running: it shows so and takes no presses. */
  loading?: boolean;
  style?: ViewStyle;
  ref?: ComponentProps<typeof Pressable>['ref'];
}

/** The `small` size of `ActivityIndicator` on every platform, and the line height of the label. */
const MARK_SIZE = 20;

/** Turns while the action runs; a still hourglass for who asked the system for less motion. */
function LoadingMark({ color }: { color: string }) {
  // Empty until the system answers, so nothing turns before it is known to be welcome.
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((isEnabled) => {
      if (isCurrent) setReduceMotion(isEnabled);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: MARK_SIZE, height: MARK_SIZE }}
    >
      {reduceMotion === true && (
        <MaterialCommunityIcons name="timer-sand" size={MARK_SIZE} color={color} />
      )}
      {reduceMotion === false && <ActivityIndicator size="small" color={color} />}
    </View>
  );
}

/**
 * `secondary` has a surface close to the screen's own, so its outline is what
 * makes it a button: `border.*` stays under 3:1 there, `text.secondary` does not.
 *
 * `danger` is an outline on a neutral surface, like `Badge`: no text token
 * reaches 4.5:1 on the dark `danger` fill. Disabled drops the variant's colour
 * for a sunken surface with secondary text, so it never reads as pressable.
 * `button-states.test.tsx` holds both to AA in both themes.
 *
 * `loading` keeps the variant's colours, which is what tells it from a button that
 * is only disabled. Its mark takes its room from the side padding, so the button
 * keeps its size.
 */
export function Button({
  title,
  variant = 'primary',
  loading = false,
  style,
  disabled,
  accessibilityState,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled) || loading;

  const getColors = () => {
    if (isDisabled && !loading) {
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
      accessibilityState={{
        ...accessibilityState,
        ...(loading && { busy: true }),
        disabled: isDisabled,
      }}
      // React Native Web ignores `accessibilityState`.
      {...(loading && { 'aria-busy': true })}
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
            ...(loading && {
              flexDirection: 'row',
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.lg - (MARK_SIZE + theme.spacing.sm) / 2,
            }),
          }}
        >
          {loading && <LoadingMark color={colors.text} />}
          <Text variant="label" color={colors.text} {...(loading && { style: { flexShrink: 1 } })}>
            {title}
          </Text>
        </Box>
      )}
    </Pressable>
  );
}
