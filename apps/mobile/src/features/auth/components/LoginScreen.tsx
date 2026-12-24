import { useState } from 'react';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  View,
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
import { Text } from '@/shared/components/Text';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';
import { getGoogleFirebaseIdentityToken } from '@/features/auth/firebaseAuth';

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Translation keys, each shown next to what it is about; `form` is a failed request. */
type FormErrors = {
  email?: string | undefined;
  password?: string | undefined;
  form?: Failure | undefined;
};

/** Only what makes the request pointless; whether the password is right is the server's call. */
function validate(email: string, password: string): FormErrors {
  const errors: FormErrors = {};
  if (!EMAIL_FORMAT.test(email)) errors.email = 'auth.email_invalid';
  if (password.length === 0) errors.password = 'auth.password_required';
  return errors;
}

type ErrorMessageProps = {
  message: string;
  variant: 'body' | 'label';
  failure?: Failure;
};

/**
 * `danger` marks the icon only: as text it stays under 4.5:1 on the dark theme.
 * No connection is neutral, as in `SceneMessage`.
 */
function ErrorMessage({ message, variant, failure }: ErrorMessageProps) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name={failure?.icon ?? 'alert-circle-outline'}
        size={variant === 'body' ? theme.spacing.xl : theme.spacing.lg}
        color={failure?.cause === 'offline' ? theme.color.text.secondary : theme.color.danger}
      />
      <Text variant={variant} style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}

export function LoginScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const styles = StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.color.bg.base,
    },
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.xl,
      paddingTop: insets.top + theme.spacing.xl,
      paddingBottom: insets.bottom + theme.spacing.xl,
    },
    hero: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    scrim: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: theme.color.bg.base,
      opacity: 0.72,
    },
    card: {
      gap: theme.spacing.md,
    },
    field: {
      gap: theme.spacing.xs,
    },
    inputInvalid: {
      borderColor: theme.color.danger,
    },
    input: {
      minHeight: theme.minTouchTarget,
      borderWidth: 1,
      borderColor: theme.color.border.subtle,
      borderRadius: theme.radius.md,
      paddingHorizontal: theme.spacing.md,
      color: theme.color.text.primary,
      backgroundColor: theme.color.bg.base,
      fontSize: theme.typography.body.size,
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

  async function playAsGuest() {
    setIsPending(true);
    setErrors({});

    try {
      await finishLogin(await apiRequest<AuthTokens>('/auth/guest', { method: 'POST' }), 'guest');
    } catch (error) {
      await clearTokens();
      setErrors({
        form: describeFailure(error),
      });
    } finally {
      setIsPending(false);
    }
  }

  async function signInWithEmail() {
    const address = email.trim();
    const invalid = validate(address, password);
    setErrors(invalid);
    if (invalid.email || invalid.password) return;

    setIsPending(true);

    try {
      const tokens = await apiRequest<AuthTokens>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: address, password }),
      });
      await finishLogin(tokens, 'email');
    } catch (error) {
      await clearTokens();
      setErrors({
        form: describeFailure(error),
      });
    } finally {
      setIsPending(false);
    }
  }

  async function signInWithSocial(provider: 'google' | 'apple') {
    setIsPending(true);
    setErrors({});

    try {
      const token =
        provider === 'google'
          ? await getGoogleFirebaseIdentityToken(email)
          : email.trim().length > 0
            ? email.trim()
            : 'jogador.apple@ricasolucoes.com.br';

      const tokens = await apiRequest<AuthTokens>('/auth/social', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          identity_token: token,
        }),
      });
      await finishLogin(tokens, 'social');
    } catch (error) {
      await clearTokens();
      setErrors({
        form: describeFailure(error),
      });
    } finally {
      setIsPending(false);
    }
  }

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
        <Card style={styles.card}>
          <Image
            accessibilityLabel={t('auth.logo_accessibility')}
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            source={require('../../../../assets/logo.png')}
            resizeMode="contain"
            style={{
              alignSelf: 'center',
              width: theme.spacing['3xl'] * 2,
              height: theme.spacing['3xl'] * 2,
            }}
          />
          <Text variant="display">{t('auth.title')}</Text>
          <Text color={theme.color.text.secondary}>{t('auth.subtitle')}</Text>
          <Button
            title={t('intro.lore_banner')}
            variant="secondary"
            onPress={() => router.push('/intro')}
          />
          {errors.form && (
            <ErrorMessage variant="body" failure={errors.form} message={t(errors.form.message)} />
          )}
          <View style={styles.field}>
            <TextInput
              accessibilityLabel={t('auth.email_label')}
              accessibilityHint={errors.email && t(errors.email)}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              onChangeText={(value) => {
                setEmail(value);
                setErrors((current) => ({ password: current.password }));
              }}
              placeholder={t('auth.email_label')}
              placeholderTextColor={theme.color.text.secondary}
              style={[styles.input, errors.email ? styles.inputInvalid : undefined]}
              value={email}
            />
            {errors.email && <ErrorMessage variant="label" message={t(errors.email)} />}
          </View>
          <View style={styles.field}>
            <TextInput
              accessibilityLabel={t('auth.password')}
              accessibilityHint={errors.password && t(errors.password)}
              autoComplete="password"
              onChangeText={(value) => {
                setPassword(value);
                setErrors((current) => ({ email: current.email }));
              }}
              placeholder={t('auth.password')}
              placeholderTextColor={theme.color.text.secondary}
              secureTextEntry
              style={[styles.input, errors.password ? styles.inputInvalid : undefined]}
              value={password}
            />
            {errors.password && <ErrorMessage variant="label" message={t(errors.password)} />}
          </View>
          <Button
            title={isPending ? t('auth.signing_in') : t('auth.email_sign_in')}
            onPress={() => void signInWithEmail()}
            disabled={isPending}
          />
          <Button
            title={isPending ? t('auth.loading') : t('auth.play_guest')}
            onPress={() => void playAsGuest()}
            disabled={isPending}
            variant="secondary"
          />
          <Button
            title={isPending ? t('auth.loading') : t('auth.apple')}
            onPress={() => void signInWithSocial('apple')}
            disabled={isPending}
            variant="secondary"
          />
          <Button
            title={isPending ? t('auth.loading') : t('auth.google')}
            onPress={() => void signInWithSocial('google')}
            disabled={isPending}
            variant="secondary"
          />
          {isPending && <ActivityIndicator color={theme.color.accent.bronze} />}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
