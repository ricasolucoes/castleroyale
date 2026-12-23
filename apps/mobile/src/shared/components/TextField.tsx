import type { ReactNode, Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  /** Shown above the input and announced as its name. */
  label: string;
  hint?: string | undefined;
  /** Replaces the hint while present. */
  error?: string | undefined;
  /** Sits inside the frame, after the text. */
  trailing?: ReactNode;
  ref?: Ref<TextInput>;
};

/**
 * A labelled text input with its hint or error underneath.
 *
 * The error is `text.primary` beside a `danger` icon: `danger` itself does not
 * reach 4.5:1 as text on the dark theme.
 */
export function TextField({ label, hint, error, trailing, ...input }: TextFieldProps) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="label">{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: error ? theme.color.danger : theme.color.border.strong,
          borderRadius: theme.radius.md,
          backgroundColor: theme.color.surface.raised,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={theme.color.text.secondary}
          {...input}
          style={{
            flex: 1,
            // Without it a web input keeps its intrinsic width and pushes `trailing` out.
            minWidth: 0,
            minHeight: theme.minTouchTarget,
            paddingHorizontal: theme.spacing.md,
            color: theme.color.text.primary,
            fontSize: theme.typography.body.size,
          }}
        />
        {trailing}
      </View>
      {error ? (
        <View
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
        >
          <MaterialCommunityIcons
            aria-hidden
            name="alert-circle-outline"
            size={theme.spacing.lg}
            color={theme.color.danger}
          />
          <Text variant="label" style={{ flex: 1 }}>
            {error}
          </Text>
        </View>
      ) : (
        hint && (
          <Text variant="caption" color={theme.color.text.secondary}>
            {hint}
          </Text>
        )
      )}
    </View>
  );
}
