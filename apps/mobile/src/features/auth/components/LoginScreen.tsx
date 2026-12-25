import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  Image,
  ImageBackground,
  Keyboard,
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
import type { AuthTokens, WorldList } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import {
  getAccountKind,
  hasStoredAccount,
  knownStoredAccount,
  saveAccountKind,
  saveTokens,
  type AccountKind,
} from '@/features/auth/SecureStorage';
import { BehindSheet } from '@/shared/components/BehindSheet';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { PasswordField } from '@/shared/components/PasswordField';
import { SheetText } from '@/shared/components/SheetContent';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { Text } from '@/shared/components/Text';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { useFocusReturn } from '@/shared/utils/useFocusReturn';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useScreenReader } from '@/shared/utils/useScreenReader';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';
import { socialProviders, type SocialProvider } from '@/features/auth/firebaseAuth';

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type SignInMethod = 'guest' | 'email' | SocialProvider['name'];

/** Translation keys, each shown next to its field. */
type FieldErrors = {
  email?: string | undefined;
  password?: string | undefined;
};

/** A failed request, shown next to the button that sent it. */
type RequestError = { method: SignInMethod; failure: Failure };

/**
 * What another guest costs, by the kind of the account it replaces. Any other kind gets
 * the careful words: it may have no login, and the city would be lost.
 */
const REPLACE_COPY: Partial<Record<AccountKind, string>> = {
  guest: 'auth.replace_copy_guest',
  email: 'auth.replace_copy_email',
};

/** Only what makes the request pointless; whether the password is right is the server's call. */
function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!EMAIL_FORMAT.test(email)) errors.email = 'auth.email_invalid';
  if (password.length === 0) errors.password = 'auth.password_required';
  return errors;
}

/**
 * `danger` marks the icon only: as text it stays under 4.5:1 on the dark theme.
 * No connection is neutral, as in `SceneMessage`.
 */
function FailedRequest({ failure }: { failure: Failure }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  return (
    <SpokenAlert
      message={t(failure.message)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name={failure.icon}
        size={theme.spacing[isTablet ? '2xl' : 'xl']}
        color={failure.cause === 'offline' ? theme.color.text.secondary : theme.color.danger}
      />
      <SheetText style={{ flex: 1 }}>{t(failure.message)}</SheetText>
    </SpokenAlert>
  );
}

/**
 * A first launch goes in as a guest, so that is the primary action; the email
 * form below it is for who already has an account.
 *
 * With an account stored on the device, the primary action is to go back to it:
 * signing in replaces its tokens, and a guest who loses them loses the city.
 *
 * Only one button is filled. It moves to the way in the player is using: the one
 * running or that just failed, or the email once its form is touched. Only the
 * colours change, so nothing moves under the finger.
 *
 * The card sits at the bottom and an error enters above its button: the card
 * grows upwards and the button that failed stays where it was.
 */
export function LoginScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<SignInMethod | null>(null);
  // Held as long as `pending` is. Two presses can come before the render that
  // disables the buttons, and each would create a guest.
  const isBusy = useRef(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [attempt, setAttempt] = useState(0);
  const [requestError, setRequestError] = useState<RequestError | null>(null);
  const passwordInput = useRef<TextInput>(null);
  const guestButton = useRef<View>(null);
  const sheetFocus = useFocusReturn(useScreenReader());
  // Both ways here from the opening are already known, so neither flashes the other.
  const [hasAccount, setHasAccount] = useState(() => knownStoredAccount() ?? false);
  // Numbered, as in the profile: a sheet dragged closed reports it late, when the
  // player may have opened the next one.
  const confirmationCount = useRef(0);
  const [confirmation, setConfirmation] = useState<number | null>(null);
  const [replaceCopy, setReplaceCopy] = useState('auth.replace_copy');
  const isPending = pending !== null;
  const isFormInUse =
    email.trim() !== '' || password !== '' || Boolean(fieldErrors.email ?? fieldErrors.password);
  const methodInUse = pending ?? requestError?.method ?? (isFormInUse ? 'email' : null);
  const styles = StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.color.bg.base,
    },
    form: { flex: 1 },
    content: {
      flexGrow: 1,
      justifyContent: 'space-between',
      width: '100%',
      maxWidth: theme.spacing['3xl'] * 12,
      alignSelf: 'center',
      gap: theme.spacing.lg,
      paddingHorizontal: theme.spacing.lg,
      paddingTop: insets.top + theme.spacing.xl,
      paddingBottom: insets.bottom + theme.spacing.lg,
    },
    // On web an image takes its own 1024x1024 as a default size, which beats the insets.
    hero: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: theme.color.bg.base,
      opacity: 0.72,
    },
    identity: { alignItems: 'center' },
    // The art is a square with its own dark ground; the round frame drops the corners.
    emblem: {
      width: theme.spacing['3xl'] * 2,
      height: theme.spacing['3xl'] * 2,
      marginBottom: theme.spacing.sm,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: theme.color.accent.bronze,
      borderRadius: theme.radius.full,
    },
    emblemArt: { width: '100%', height: '100%' },
    story: {
      minHeight: theme.minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.lg,
    },
    storyText: { textDecorationLine: 'underline' },
    card: { gap: theme.spacing.md },
    signIn: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.md,
      borderTopWidth: 1,
      borderTopColor: theme.color.border.subtle,
    },
  });

  useEffect(() => {
    let isCurrent = true;
    void hasStoredAccount().then((isStored) => {
      if (isCurrent) setHasAccount(isStored);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const cancelNewGuest = useCallback(() => {
    if (confirmation !== confirmationCount.current) return;
    sheetFocus.closing();
    setConfirmation(null);
  }, [confirmation, sheetFocus]);

  /** The account is on the device by now: a failure here is for the opening to report and retry. */
  async function enterGame(kind: AccountKind) {
    try {
      await saveAccountKind(kind);
      const { worlds } = await apiRequest<WorldList>('/game/worlds', {}, { authenticated: true });
      router.replace(worlds.some((world) => world.has_player) ? '/(tabs)/city' : '/onboarding');
    } catch {
      router.replace('/');
    }
  }

  async function signIn(
    method: SignInMethod,
    kind: AccountKind,
    requestTokens: () => Promise<AuthTokens>,
  ) {
    if (isBusy.current) return;
    isBusy.current = true;

    // Without the keyboard the button and its answer are both on screen.
    Keyboard.dismiss();
    setPending(method);
    setFieldErrors({});
    setRequestError(null);
    try {
      const tokens = await requestTokens();
      await saveTokens(tokens.access_token, tokens.refresh_token);
    } catch (error) {
      // The stored tokens stay: they may be a guest's only proof of the account.
      setRequestError({ method, failure: describeFailure(error) });
      isBusy.current = false;
      setPending(null);
      return;
    }
    // Still pending until this screen leaves, so no second guest can be created.
    await enterGame(kind);
  }

  /** Reads again on each press: this screen may be older than the account. */
  async function playAsGuest() {
    if (isBusy.current) return;
    isBusy.current = true;

    setPending('guest');
    const isStored = knownStoredAccount() ?? (await hasStoredAccount());
    const kind = isStored ? await getAccountKind().catch(() => null) : null;
    // `createGuest` takes it again before anything else can run.
    isBusy.current = false;
    if (isStored) {
      Keyboard.dismiss();
      setPending(null);
      setHasAccount(true);
      setReplaceCopy((kind && REPLACE_COPY[kind]) ?? 'auth.replace_copy');
      sheetFocus.openedBy(() => guestButton.current);
      setConfirmation(++confirmationCount.current);
      return;
    }
    await createGuest();
  }

  function createGuest() {
    sheetFocus.closing();
    setConfirmation(null);
    return signIn('guest', 'guest', () =>
      apiRequest<AuthTokens>('/auth/guest', { method: 'POST' }),
    );
  }

  async function signInWithEmail() {
    const address = email.trim();
    const invalid = validate(address, password);
    if (invalid.email || invalid.password) {
      setFieldErrors(invalid);
      setAttempt((count) => count + 1);
      setRequestError(null);
      return;
    }

    await signIn('email', 'email', () =>
      apiRequest<AuthTokens>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: address, password }),
      }),
    );
  }

  function signInWithSocial(provider: SocialProvider) {
    return signIn(provider.name, 'social', async () =>
      apiRequest<AuthTokens>('/auth/social', {
        method: 'POST',
        body: JSON.stringify({
          provider: provider.name,
          identity_token: await provider.getIdentityToken(),
        }),
      }),
    );
  }

  function returnToAccount() {
    router.replace('/');
  }

  const failureOf = (method: SignInMethod) =>
    requestError?.method === method && <FailedRequest failure={requestError.failure} />;

  const emphasis = (method: SignInMethod | 'return') => {
    const primary = methodInUse ?? (hasAccount ? 'return' : 'guest');
    return method === primary ? 'primary' : 'secondary';
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ImageBackground
        accessibilityElementsHidden
        importantForAccessibility="no"
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={require('../../../../assets/game/castle-hero.jpg')}
        resizeMode="cover"
        style={styles.hero}
      >
        <View style={styles.scrim} />
      </ImageBackground>
      <BehindSheet style={styles.form}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.identity}>
            <View style={styles.emblem}>
              <Image
                accessibilityLabel={t('auth.logo_accessibility')}
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                source={require('../../../../assets/logo.png')}
                resizeMode="cover"
                style={styles.emblemArt}
              />
            </View>
            <Text variant="display" accessibilityRole="header">
              {t('auth.title')}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={isPending}
              onPress={() => router.push('/intro')}
              style={styles.story}
            >
              <Text variant="label" style={styles.storyText}>
                {t('intro.lore_banner')}
              </Text>
            </Pressable>
          </View>
          <Card style={styles.card}>
            {hasAccount && (
              <Button
                isLarge={isTablet}
                variant={emphasis('return')}
                title={t('auth.return_to_account')}
                onPress={returnToAccount}
                disabled={isPending}
              />
            )}
            {failureOf('guest')}
            <Button
              isLarge={isTablet}
              ref={guestButton}
              variant={emphasis('guest')}
              title={pending === 'guest' ? t('auth.loading') : t('auth.play_guest')}
              loading={pending === 'guest'}
              onPress={() => void playAsGuest()}
              disabled={isPending}
            />
            <View style={styles.signIn}>
              <SheetText variant="label" color={theme.color.text.secondary}>
                {t('auth.have_account')}
              </SheetText>
              {hasAccount && <SheetText>{t('auth.session_locked')}</SheetText>}
              <TextField
                isLarge={isTablet}
                label={t('auth.email_label')}
                error={fieldErrors.email && t(fieldErrors.email)}
                attempt={attempt}
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                editable={!isPending}
                keyboardType="email-address"
                onChangeText={(value) => {
                  setEmail(value);
                  setFieldErrors((current) => ({ password: current.password }));
                  setRequestError(null);
                }}
                onSubmitEditing={() => passwordInput.current?.focus()}
                placeholder={t('auth.email_placeholder')}
                returnKeyType="next"
                submitBehavior="submit"
                textContentType="emailAddress"
                value={email}
              />
              <PasswordField
                isLarge={isTablet}
                ref={passwordInput}
                label={t('auth.password_label')}
                error={fieldErrors.password && t(fieldErrors.password)}
                attempt={attempt}
                autoComplete="current-password"
                editable={!isPending}
                onChangeText={(value) => {
                  setPassword(value);
                  setFieldErrors((current) => ({ email: current.email }));
                  setRequestError(null);
                }}
                onSubmitEditing={() => void signInWithEmail()}
                returnKeyType="go"
                textContentType="password"
                value={password}
              />
              {failureOf('email')}
              <Button
                isLarge={isTablet}
                title={pending === 'email' ? t('auth.signing_in') : t('auth.email_sign_in')}
                loading={pending === 'email'}
                onPress={() => void signInWithEmail()}
                disabled={isPending}
                variant={emphasis('email')}
              />
              {socialProviders.map((provider) => (
                <Fragment key={provider.name}>
                  {failureOf(provider.name)}
                  <Button
                    isLarge={isTablet}
                    title={
                      pending === provider.name ? t('auth.signing_in') : t(`auth.${provider.name}`)
                    }
                    loading={pending === provider.name}
                    onPress={() => void signInWithSocial(provider)}
                    disabled={isPending}
                    variant={emphasis(provider.name)}
                  />
                </Fragment>
              ))}
            </View>
          </Card>
        </ScrollView>
      </BehindSheet>
      {confirmation !== null && (
        <ConfirmSheet
          key={confirmation}
          testID="new-guest-confirm"
          title={t('auth.replace_title')}
          message={t(replaceCopy)}
          confirmTitle={t('auth.replace_anyway')}
          bottomInset={insets.bottom}
          onConfirm={() => void createGuest()}
          onCancel={cancelNewGuest}
        />
      )}
    </KeyboardAvoidingView>
  );
}
