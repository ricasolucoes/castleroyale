import { Fragment, useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  AccessibilityInfo,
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
  clearTokens,
  saveAccountKind,
  saveTokens,
  type AccountKind,
} from '@/features/auth/SecureStorage';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { PasswordField } from '@/shared/components/PasswordField';
import { Text } from '@/shared/components/Text';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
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
  return (
    <View
      accessible
      accessibilityLabel={t(failure.message)}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name={failure.icon}
        size={theme.spacing.xl}
        color={failure.cause === 'offline' ? theme.color.text.secondary : theme.color.danger}
      />
      <Text style={{ flex: 1 }}>{t(failure.message)}</Text>
    </View>
  );
}

/**
 * A first launch goes in as a guest, so that is the primary action; the email
 * form below it is for who already has an account.
 *
 * The card sits at the bottom and an error enters above its button: the card
 * grows upwards and the button that failed stays where it was.
 */
export function LoginScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<SignInMethod | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState<RequestError | null>(null);
  const passwordInput = useRef<TextInput>(null);
  const isPending = pending !== null;
  const styles = StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.color.bg.base,
    },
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

  async function finishLogin(tokens: AuthTokens, kind: AccountKind) {
    await saveTokens(tokens.access_token, tokens.refresh_token);
    await saveAccountKind(kind);
    const worlds = await apiRequest<WorldList>('/game/worlds', {}, { authenticated: true });
    router.replace(
      worlds.worlds.some((world) => world.has_player) ? '/(tabs)/city' : '/onboarding',
    );
  }

  async function signIn(
    method: SignInMethod,
    kind: AccountKind,
    requestTokens: () => Promise<AuthTokens>,
  ) {
    if (isPending) return;

    // Without the keyboard the button and its answer are both on screen.
    Keyboard.dismiss();
    setPending(method);
    setFieldErrors({});
    setRequestError(null);
    try {
      await finishLogin(await requestTokens(), kind);
    } catch (error) {
      await clearTokens();
      const failure = describeFailure(error);
      setRequestError({ method, failure });
      // iOS has no live regions.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t(failure.message));
    } finally {
      setPending(null);
    }
  }

  function playAsGuest() {
    return signIn('guest', 'guest', () =>
      apiRequest<AuthTokens>('/auth/guest', { method: 'POST' }),
    );
  }

  async function signInWithEmail() {
    const address = email.trim();
    const invalid = validate(address, password);
    if (invalid.email || invalid.password) {
      setFieldErrors(invalid);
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

  const failureOf = (method: SignInMethod) =>
    requestError?.method === method && <FailedRequest failure={requestError.failure} />;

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
          {failureOf('guest')}
          <Button
            title={pending === 'guest' ? t('auth.loading') : t('auth.play_guest')}
            accessibilityState={{ busy: pending === 'guest' }}
            onPress={() => void playAsGuest()}
            disabled={isPending}
          />
          <View style={styles.signIn}>
            <Text variant="label" color={theme.color.text.secondary}>
              {t('auth.have_account')}
            </Text>
            <TextField
              label={t('auth.email_label')}
              error={fieldErrors.email && t(fieldErrors.email)}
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
              ref={passwordInput}
              label={t('auth.password_label')}
              error={fieldErrors.password && t(fieldErrors.password)}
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
              title={pending === 'email' ? t('auth.signing_in') : t('auth.email_sign_in')}
              accessibilityState={{ busy: pending === 'email' }}
              onPress={() => void signInWithEmail()}
              disabled={isPending}
              variant="secondary"
            />
            {socialProviders.map((provider) => (
              <Fragment key={provider.name}>
                {failureOf(provider.name)}
                <Button
                  title={
                    pending === provider.name ? t('auth.signing_in') : t(`auth.${provider.name}`)
                  }
                  accessibilityState={{ busy: pending === provider.name }}
                  onPress={() => void signInWithSocial(provider)}
                  disabled={isPending}
                  variant="secondary"
                />
              </Fragment>
            ))}
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
