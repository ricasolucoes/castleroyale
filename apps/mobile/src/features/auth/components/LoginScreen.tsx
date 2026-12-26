import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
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
  type LayoutRectangle,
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
import { ThemeScope, useTheme } from '@/theme';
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
 * In the file's own pixels. Above `skyBottom`, a share of the height, no pixel takes light
 * text under 4.5:1, so there is no veil. Measure again if the file changes.
 */
const ART = { width: 1640, height: 2360, skyBottom: 0.28 };

/** How much taller than the screen the art may get for the sky to reach under the link. */
const MAX_STRETCH = 1.25;

type Size = Pick<LayoutRectangle, 'width' | 'height'>;

/** Where the sky ends in a frame this big, which the art covers from its centre. */
function skyHeight({ width, height }: Size): number {
  const artHeight = Math.max((ART.height * width) / ART.width, height);
  return (height - artHeight) / 2 + artHeight * ART.skyBottom;
}

/** The height for the art, and whether text down to `textBottom` then has only sky behind. */
function placeArt(screen: Size, textBottom: number) {
  // What shows below the screen is cut: the castle comes lower and a little larger.
  const height = Math.max(screen.height, textBottom / ART.skyBottom);
  const isOnSky =
    height <= screen.height * MAX_STRETCH && textBottom <= skyHeight({ ...screen, height }) + 1;
  return { height: isOnSky ? height : screen.height, isOnSky };
}

type BackdropProps = {
  /** Unknown until the screen is measured. */
  height: number | undefined;
  onResize: (screen: Size) => void;
};

/** The dusk is dark in both themes, before it loads too. */
function Backdrop({ height, onResize }: BackdropProps) {
  const theme = useTheme();
  return (
    <View
      testID="login-backdrop"
      onLayout={({ nativeEvent }) => onResize(nativeEvent.layout)}
      style={{
        ...StyleSheet.absoluteFill,
        overflow: 'hidden',
        backgroundColor: theme.color.bg.base,
      }}
    >
      <ImageBackground
        accessibilityElementsHidden
        importantForAccessibility="no"
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={require('../../../../assets/story/gate.jpg')}
        resizeMode="cover"
        // On web an image takes its own size as a default.
        style={{ width: '100%', height: height ?? '100%' }}
      />
    </View>
  );
}

type IdentityProps = {
  hasPlate: boolean;
  /** How far its last line ends from its top. */
  onTextHeight: (height: number) => void;
  isDisabled: boolean;
};

/**
 * Light text on the sky. In large text or a low window it would reach the castle, which
 * is as light as the text: then it gets a plate. Scrolling only takes it further up.
 */
function Identity({ hasPlate, onTextHeight, isDisabled }: IdentityProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [height, setHeight] = useState(0);
  // The link is centred in its touch target, so this is also the room under it.
  const [linkTop, setLinkTop] = useState(0);
  useEffect(() => onTextHeight(height - linkTop), [height, linkTop, onTextHeight]);
  const styles = StyleSheet.create({
    identity: { alignItems: 'center' },
    // Behind the block, not around it: the block keeps its size, which decides on the plate.
    plate: {
      ...StyleSheet.absoluteFill,
      top: -theme.spacing.md,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.bg.base,
    },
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
    title: { textAlign: 'center' },
    story: {
      minHeight: theme.minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.lg,
    },
    storyText: { textAlign: 'center', textDecorationLine: 'underline' },
  });

  return (
    <View
      testID="login-identity"
      style={styles.identity}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
    >
      {hasPlate && <View testID="login-plate" style={styles.plate} />}
      <View style={styles.emblem}>
        <Image
          accessibilityLabel={t('auth.logo_accessibility')}
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          source={require('../../../../assets/logo.png')}
          resizeMode="cover"
          style={styles.emblemArt}
        />
      </View>
      <Text variant="display" accessibilityRole="header" style={styles.title}>
        {t('auth.title')}
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={isDisabled}
        onPress={() => router.push('/intro')}
        style={styles.story}
      >
        <Text
          variant="label"
          style={styles.storyText}
          onLayout={({ nativeEvent }) => setLinkTop(nativeEvent.layout.y)}
        >
          {t('intro.lore_banner')}
        </Text>
      </Pressable>
    </View>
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
  const [screen, setScreen] = useState<Size | null>(null);
  const [identityHeight, setIdentityHeight] = useState(0);
  // Not the measured position: on web a block that only moves is not measured again.
  const identityTop = insets.top + theme.spacing.xl;
  const art = screen && placeArt(screen, identityTop + identityHeight);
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
      paddingTop: identityTop,
      paddingBottom: insets.bottom + theme.spacing.lg,
    },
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
      <StatusBar style="light" />
      <ThemeScope value="dark">
        <Backdrop height={art?.height} onResize={setScreen} />
      </ThemeScope>
      <BehindSheet style={styles.form}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <ThemeScope value="dark">
            <Identity
              hasPlate={art?.isOnSky === false}
              onTextHeight={setIdentityHeight}
              isDisabled={isPending}
            />
          </ThemeScope>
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
