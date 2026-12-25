import { useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { ApiError, apiRequest } from '@/api/client';
import { getAccountKind, saveAccountKind } from '@/features/auth/SecureStorage';
import { Button } from '@/shared/components/Button';
import { PasswordField } from '@/shared/components/PasswordField';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { SheetText } from '@/shared/components/SheetContent';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { useIsTablet } from '@/shared/utils/useIsTablet';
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
  const isTablet = useIsTablet();
  const { fontScale } = useWindowDimensions();
  const { t } = useTranslation();
  const passwordInput = useRef<TextInput>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'editing' | 'pending' | 'done' | 'linked'>('editing');
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempt, setAttempt] = useState(0);
  const isPending = status === 'pending';
  const backIcon = theme.spacing[isTablet ? '2xl' : 'xl'];
  const messageIcon = theme.spacing[isTablet ? '3xl' : '2xl'];
  const column = {
    width: '100%',
    // On a tablet, wide enough for the subtitle to fit on one line in every language.
    maxWidth: theme.spacing['3xl'] * (isTablet ? 15 : 12),
    alignSelf: 'center',
    paddingHorizontal: theme.spacing.lg,
  } as const;
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.color.bg.base },
    content: {
      ...column,
      gap: theme.spacing.lg,
      paddingTop: insets.top + theme.spacing.sm,
      paddingBottom: theme.spacing.lg,
      ...(isTablet && { flexGrow: 1, paddingBottom: insets.bottom + theme.spacing.lg }),
    },
    // On a tablet, content and button are one group, centred in what the screen leaves.
    group: { flexGrow: 1, justifyContent: 'center', gap: theme.spacing.xl },
    groupActions: { gap: theme.spacing.md },
    // One line is always kept, so a short failure moves nothing.
    failure: {
      minHeight: theme.spacing['2xl'] * Math.max(1, fontScale),
      justifyContent: 'flex-end',
    },
    footer: { borderTopWidth: 1, borderTopColor: theme.color.border.subtle },
    footerContent: {
      ...column,
      gap: theme.spacing.sm,
      paddingTop: theme.spacing.md,
      paddingBottom: insets.bottom + theme.spacing.lg,
    },
    iconButton: {
      width: theme.minTouchTarget,
      height: theme.minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Lines the arrow itself, not its touch area, up with the text below.
    back: { marginLeft: (backIcon - theme.minTouchTarget) / 2 },
    heading: { gap: theme.spacing.sm },
    message: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
    // Wider on a tablet, so the longest title does not leave one word on its second line.
    outcome: { gap: theme.spacing[isTablet ? 'xl' : 'sm'] },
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
    setAttempt((count) => count + 1);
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

  const content =
    status === 'done' ? (
      <SpokenAlert
        isPolite
        message={[t('auth.upgrade_success'), t('auth.upgrade_success_copy')]}
        style={styles.heading}
      >
        <View style={[styles.message, styles.outcome]}>
          <MaterialCommunityIcons
            name="shield-check"
            size={messageIcon}
            color={theme.color.success}
          />
          <SheetText variant="title" style={styles.messageText}>
            {t('auth.upgrade_success')}
          </SheetText>
        </View>
        <SheetText color={theme.color.text.secondary}>{t('auth.upgrade_success_copy')}</SheetText>
      </SpokenAlert>
    ) : status === 'linked' ? (
      <SpokenAlert
        isPolite
        message={t('auth.already_linked')}
        style={[styles.message, styles.outcome]}
      >
        <MaterialCommunityIcons
          aria-hidden
          name="link-variant"
          size={messageIcon}
          color={theme.color.text.secondary}
        />
        <SheetText variant="title" style={styles.messageText}>
          {t('auth.already_linked')}
        </SheetText>
      </SpokenAlert>
    ) : (
      <>
        <View style={styles.heading}>
          <SheetText accessibilityRole="header" variant="title">
            {t('auth.upgrade_title')}
          </SheetText>
          <SheetText color={theme.color.text.secondary}>{t('auth.upgrade_copy')}</SheetText>
        </View>
        <TextField
          isLarge={isTablet}
          label={t('auth.email_label')}
          error={errors.email && t(errors.email)}
          attempt={attempt}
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
        <PasswordField
          ref={passwordInput}
          isLarge={isTablet}
          label={t('auth.password_label')}
          hint={t('auth.password_hint')}
          error={errors.password && t(errors.password)}
          attempt={attempt}
          autoComplete="new-password"
          editable={!isPending}
          onChangeText={(value) => {
            setPassword(value);
            setErrors((current) => ({ email: current.email }));
          }}
          onSubmitEditing={() => void upgrade()}
          returnKeyType="done"
          textContentType="newPassword"
          value={password}
        />
      </>
    );

  const failure = errors.form && (
    <SpokenAlert message={t(errors.form.message)} style={styles.message}>
      <MaterialCommunityIcons
        aria-hidden
        name={errors.form.icon}
        size={theme.spacing.xl}
        color={errors.form.cause === 'offline' ? theme.color.text.secondary : theme.color.danger}
      />
      <SheetText style={styles.messageText}>{t(errors.form.message)}</SheetText>
    </SpokenAlert>
  );

  const actions =
    status === 'done' || status === 'linked' ? (
      <Button
        isLarge={isTablet}
        title={t('auth.back_to_profile')}
        onPress={() => router.dismissTo('/(tabs)/profile')}
      />
    ) : (
      <>
        {isTablet ? <View style={styles.failure}>{failure}</View> : failure}
        <Button
          isLarge={isTablet}
          title={isPending ? t('auth.upgrading') : t('auth.upgrade_cta')}
          onPress={() => void upgrade()}
          loading={isPending}
        />
      </>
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
            size={backIcon}
            color={theme.color.text.primary}
          />
        </Pressable>

        {isTablet ? (
          <View style={styles.group}>
            {content}
            <View style={styles.groupActions}>{actions}</View>
          </View>
        ) : (
          content
        )}
      </ScrollView>

      {!isTablet && (
        <View style={styles.footer}>
          <View style={styles.footerContent}>{actions}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
