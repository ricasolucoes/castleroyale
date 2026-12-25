import React, {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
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
  /** The label one size up, for a sheet on a tablet. */
  isLarge?: boolean;
  style?: ViewStyle;
  ref?: ComponentProps<typeof Pressable>['ref'];
}

/** The `small` size of `ActivityIndicator` on every platform, and the line height of the label. */
const MARK_SIZE = 20;

const NO_PRESSES = {
  onPress: undefined,
  onPressIn: undefined,
  onPressMove: undefined,
  onPressOut: undefined,
  onLongPress: undefined,
};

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
 * keeps its size. The padding at rest is what that takes: it leaves the mark and the
 * label no closer than `sm` to the edge.
 *
 * On the web it also stays focusable, and ignores the presses itself: a disabled
 * `<button>` drops the keyboard focus to the page, and the action is one the player
 * may want to repeat.
 */
export function Button({
  title,
  variant = 'primary',
  loading = false,
  isLarge = false,
  style,
  disabled,
  accessibilityState,
  ref,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  // Loading wins over `disabled`, which screens often turn on for the same reason.
  const isDisabled = Boolean(disabled) && !loading;
  // Only on the web does a disabled button lose the focus.
  const isHeldOnWeb = loading && Platform.OS === 'web';
  const labelStyle = {
    ...(isLarge && { fontWeight: theme.typography.label.weight }),
    ...(loading && { flexShrink: 1 }),
  };

  const host = useRef<View>(null);
  useImperativeHandle(ref as Ref<View>, () => host.current as View, []);
  // React Native Web turns every `aria-disabled` it is given into the native
  // `disabled`, so the attribute alone has to be written on the element.
  useLayoutEffect(() => {
    if (!isHeldOnWeb) return;
    const element = host.current as unknown as Element;
    element.setAttribute('aria-disabled', 'true');
    return () => element.removeAttribute('aria-disabled');
  }, [isHeldOnWeb]);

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
  const sidePadding = theme.spacing.lg + theme.spacing.xs;
  const markGap = theme.spacing.xs;

  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      ref={host}
      style={isHeldOnWeb ? [style, { cursor: 'auto' }] : style}
      {...(isHeldOnWeb && NO_PRESSES)}
      disabled={isDisabled || (loading && !isHeldOnWeb)}
      accessibilityState={{
        ...accessibilityState,
        ...(loading && { busy: true }),
        disabled: isDisabled || loading,
      }}
      // React Native Web ignores `accessibilityState`.
      {...(loading && { 'aria-busy': true })}
    >
      {({ pressed }) => (
        <Box
          py="md"
          borderRadius="md"
          style={{
            minHeight: theme.minTouchTarget,
            paddingHorizontal: sidePadding,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed && !isDisabled && !loading ? 0.8 : 1,
            ...(loading && {
              flexDirection: 'row',
              gap: markGap,
              paddingHorizontal: sidePadding - (MARK_SIZE + markGap) / 2,
            }),
          }}
        >
          {loading && <LoadingMark color={colors.text} />}
          <Text variant={isLarge ? 'heading' : 'label'} color={colors.text} style={labelStyle}>
            {title}
          </Text>
        </Box>
      )}
    </Pressable>
  );
}
