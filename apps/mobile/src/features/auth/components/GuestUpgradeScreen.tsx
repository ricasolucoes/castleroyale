import { useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { ApiError, apiRequest } from '@/api/client';
import { getAccountKind, saveAccountKind } from '@/features/auth/SecureStorage';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

// Both mirror the server's rules in AuthController::upgrade.
const MIN_PASSWORD_LENGTH = 8;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Translation keys, each shown next to what it is about; `form` is a failed request. */
type FormErrors = {
  email?: string | undefined;
  password?: string | undefined;
  form?: Failure | undefined;
};

function validate(email: string, password: string): FormErrors {
  const errors: FormErrors = {};
  if (!EMAIL_FORMAT.test(email)) errors.email = 'auth.email_invalid';
  // Counted by character, as the server does, not by UTF-16 unit.
  if ([...password].length < MIN_PASSWORD_LENGTH) errors.password = 'auth.password_short';
  return errors;
}

function readErrors(error: unknown): FormErrors {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_FAILED') {
    return { form: describeFailure(error) };
  }

  const fields = (error.details?.['fields'] ?? {}) as Record<string, string[] | undefined>;
  const errors: FormErrors = {};
  if (fields['email']) {
    // The contract names the field but not the rule. The form already checked
    // format and length, so what is left is an address in use, unless the
    // server's stricter format check says otherwise.
    errors.email = fields['email'].some((message) => /valid email/i.test(message))
      ? 'auth.email_invalid'
      : 'auth.email_taken';
  }
  if (fields['password']) errors.password = 'auth.password_short';
  return errors.email || errors.password ? errors : { form: describeFailure(error) };
}

/** The server already holds the truth; failing to note it here must not undo that. */
async function rememberLinkedAccount() {
  try {
    await saveAccountKind('email');
  } catch {
    // The kind is still in memory; the profile falls back to neutral copy after a restart.
  }
}

/**
 * The server refused because the account stopped being a guest, without saying
 * how it signs in. A `guest` marker is therefore out of date, and email is the
 * only link this app offers. With no marker it may be email or social, so it
 * stays unknown rather than have the profile state the wrong one.
 */
async function correctGuestMarker() {
  const kind = await getAccountKind().catch(() => null);
  if (kind === 'guest') await rememberLinkedAccount();
}

export function GuestUpgradeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const passwordInput = useRef<TextInput>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [status, setStatus] = useState<'editing' | 'pending' | 'done' | 'linked'>('editing');
  const [errors, setErrors] = useState<FormErrors>({});
  const isPending = status === 'pending';
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.color.bg.base },
    content: {
      width: '100%',
      maxWidth: theme.spacing['3xl'] * 12,
      alignSelf: 'center',
      gap: theme.spacing.lg,
      paddingTop: insets.top + theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
      paddingBottom: insets.bottom + theme.spacing.xl,
    },
    iconButton: {
      width: theme.minTouchTarget,
      height: theme.minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Lines the arrow itself, not its touch area, up with the text below.
    back: { marginLeft: (theme.spacing.xl - theme.minTouchTarget) / 2 },
    heading: { gap: theme.spacing.sm },
    message: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
    messageText: { flex: 1 },
  });

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/profile');
  }

  async function upgrade() {
    if (isPending) return;

    const address = email.trim();
    const invalid = validate(address, password);
    setErrors(invalid);
    if (invalid.email || invalid.password) return;

    setStatus('pending');
    try {
      await apiRequest(
        '/auth/upgrade',
        { method: 'POST', body: JSON.stringify({ email: address, password }) },
        { authenticated: true },
      );
      await rememberLinkedAccount();
      setPassword('');
      setStatus('done');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CONFLICT') {
        await correctGuestMarker();
        setPassword('');
        setStatus('linked');
        return;
      }
      setErrors(readErrors(error));
      setStatus('editing');
    }
  }

  const backToProfile = (
    <Button
      title={t('auth.back_to_profile')}
      onPress={() => router.dismissTo('/(tabs)/profile')}
    />
  );

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={goBack}
          style={[styles.iconButton, styles.back]}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={theme.spacing.xl}
            color={theme.color.text.primary}
          />
        </Pressable>

        {status === 'done' ? (
          <>
            <View accessibilityLiveRegion="polite" style={styles.heading}>
              <View style={styles.message}>
                <MaterialCommunityIcons
                  name="shield-check"
                  size={theme.spacing['2xl']}
                  color={theme.color.success}
                />
                <Text variant="title" style={styles.messageText}>
                  {t('auth.upgrade_success')}
                </Text>
              </View>
              <Text color={theme.color.text.secondary}>{t('auth.upgrade_success_copy')}</Text>
            </View>
            {backToProfile}
          </>
        ) : status === 'linked' ? (
          <>
            <View accessibilityLiveRegion="polite" style={styles.message}>
              <MaterialCommunityIcons
                aria-hidden
                name="link-variant"
                size={theme.spacing['2xl']}
                color={theme.color.text.secondary}
              />
              <Text variant="title" style={styles.messageText}>
                {t('auth.already_linked')}
              </Text>
            </View>
            {backToProfile}
          </>
        ) : (
          <>
            <View style={styles.heading}>
              <Text variant="title">{t('auth.upgrade_title')}</Text>
              <Text color={theme.color.text.secondary}>{t('auth.upgrade_copy')}</Text>
            </View>
            <TextField
              label={t('auth.email_label')}
              error={errors.email && t(errors.email)}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              editable={!isPending}
              keyboardType="email-address"
              maxLength={MAX_EMAIL_LENGTH}
              onChangeText={(value) => {
                setEmail(value);
                setErrors((current) => ({ password: current.password }));
              }}
              onSubmitEditing={() => passwordInput.current?.focus()}
              placeholder={t('auth.email_placeholder')}
              returnKeyType="next"
              submitBehavior="submit"
              textContentType="emailAddress"
              value={email}
            />
            <TextField
              ref={passwordInput}
              label={t('auth.password_label')}
              hint={t('auth.password_hint')}
              error={errors.password && t(errors.password)}
              autoCapitalize="none"
              autoComplete="new-password"
              autoCorrect={false}
              editable={!isPending}
              onChangeText={(value) => {
                setPassword(value);
                setErrors((current) => ({ email: current.email }));
              }}
              onSubmitEditing={() => void upgrade()}
              returnKeyType="done"
              secureTextEntry={!isPasswordVisible}
              textContentType="newPassword"
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    isPasswordVisible ? 'auth.hide_password' : 'auth.show_password',
                  )}
                  onPress={() => setIsPasswordVisible((visible) => !visible)}
                  style={styles.iconButton}
                >
                  <MaterialCommunityIcons
                    name={isPasswordVisible ? 'eye-off' : 'eye'}
                    size={theme.spacing.xl}
                    color={theme.color.text.secondary}
                  />
                </Pressable>
              }
              value={password}
            />
            {errors.form && (
              <View accessibilityLiveRegion="polite" style={styles.message}>
                <MaterialCommunityIcons
                  aria-hidden
                  name={errors.form.icon}
                  size={theme.spacing.xl}
                  color={
                    errors.form.cause === 'offline'
                      ? theme.color.text.secondary
                      : theme.color.danger
                  }
                />
                <Text style={styles.messageText}>{t(errors.form.message)}</Text>
              </View>
            )}
            <Button
              title={isPending ? t('auth.upgrading') : t('auth.upgrade_cta')}
              onPress={() => void upgrade()}
              disabled={isPending}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
