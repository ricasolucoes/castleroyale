import { useState, type ReactNode, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  /** Shown above the input and announced as its name. */
  label: string;
  hint?: string | undefined;
  /** Replaces the hint while present. */
  error?: string | undefined;
  /** Which refused form the error is about: see `SpokenAlert`. */
  attempt?: number;
  /** Sits inside the frame, after the text. */
  trailing?: ReactNode;
  /** Everything one size up, for a form on a tablet. */
  isLarge?: boolean;
  ref?: Ref<TextInput>;
};

/**
 * A labelled text input with its hint or error underneath.
 *
 * The error is `text.primary` beside a `danger` icon: `danger` itself does not
 * reach 4.5:1 as text on the dark theme.
 *
 * The outline is `text.secondary`, as in a `secondary` Button: `border.*` stays
 * under 3:1 on every surface a field sits on. Focus doubles its width and takes
 * the same amount off the margin, so nothing around it moves.
 *
 * With `editable={false}` it sinks like a disabled Button. What was typed stays
 * `text.primary`: in `text.secondary` it would read as the placeholder. Focus still
 * shows, because on web a locked field keeps it.
 */
export function TextField({
  label,
  hint,
  error,
  attempt = 0,
  trailing,
  isLarge = false,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps) {
  const theme = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const isLocked = input.editable === false;
  const labelVariant = isLarge ? 'heading' : 'label';
  const labelStyle = isLarge && { fontWeight: theme.typography.label.weight };

  const outline = () => {
    if (isLocked) return isFocused ? theme.color.text.primary : theme.color.border.subtle;
    if (error) return theme.color.danger;
    return isFocused ? theme.color.text.primary : theme.color.text.secondary;
  };

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant={labelVariant} style={labelStyle}>
        {label}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: isFocused ? 2 : 1,
          margin: isFocused ? -1 : 0,
          borderColor: outline(),
          borderRadius: theme.radius.md,
          backgroundColor: isLocked ? theme.color.bg.sunken : theme.color.surface.raised,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={theme.color.text.secondary}
          {...input}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          style={{
            flex: 1,
            // Without it a web input keeps its intrinsic width and pushes `trailing` out.
            minWidth: 0,
            // The frame shows the focus; the browser would draw a second one inside it.
            // Firefox ignores the width while the style is its default `auto`, and
            // React Native has no `none`.
            outlineStyle: 'solid',
            outlineWidth: 0,
            minHeight: isLarge ? theme.spacing['3xl'] : theme.minTouchTarget,
            paddingHorizontal: theme.spacing.md,
            color: theme.color.text.primary,
            fontSize: theme.typography[isLarge ? 'heading' : 'body'].size,
          }}
        />
        {trailing}
      </View>
      {error ? (
        <SpokenAlert
          isPolite
          message={error}
          attempt={attempt}
          style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
        >
          <MaterialCommunityIcons
            aria-hidden
            name="alert-circle-outline"
            size={isLarge ? theme.spacing.xl : theme.spacing.lg}
            color={theme.color.danger}
            // The icon's own line box is taller than the hint this row replaces.
            style={isLarge && { lineHeight: theme.spacing.xl }}
          />
          <Text variant={labelVariant} style={[labelStyle, { flex: 1 }]}>
            {error}
          </Text>
        </SpokenAlert>
      ) : (
        hint && (
          <Text variant={isLarge ? 'body' : 'caption'} color={theme.color.text.secondary}>
            {hint}
          </Text>
        )
      )}
    </View>
  );
}
