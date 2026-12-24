import { useState } from 'react';
import { Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { TextField, type TextFieldProps } from '@/shared/components/TextField';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type PasswordFieldProps = Omit<
  TextFieldProps,
  'autoCapitalize' | 'autoCorrect' | 'secureTextEntry' | 'trailing'
>;

/**
 * A `TextField` that starts hidden, with a button to show what was typed. The
 * button is locked with the field; its icon already has a disabled Button's colour.
 */
export function PasswordField(props: PasswordFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const isLocked = props.editable === false;

  return (
    <TextField
      {...props}
      autoCapitalize="none"
      autoCorrect={false}
      secureTextEntry={!isVisible}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(isVisible ? 'auth.hide_password' : 'auth.show_password')}
          accessibilityState={{ disabled: isLocked }}
          disabled={isLocked}
          onPress={() => setIsVisible((visible) => !visible)}
          style={{
            width: theme.minTouchTarget,
            height: theme.minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons
            name={isVisible ? 'eye-off' : 'eye'}
            size={theme.spacing.xl}
            color={theme.color.text.secondary}
          />
        </Pressable>
      }
    />
  );
}
