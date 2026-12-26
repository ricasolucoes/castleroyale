import { useRef, useState, type RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { ApiError } from '@/api/client';
import { useCreateAlliance } from '@/features/alliance/api/useCreateAlliance';
import { ActionError } from '@/shared/components/ActionError';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { TextField } from '@/shared/components/TextField';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

// All four mirror the server's rules in CreateAllianceController.
const NAME = { min: 3, max: 32 };
const TAG = { min: 2, max: 5 };

// Only what is certainly not a letter or a digit. The server also takes accented
// letters and other alphabets, and has the last word on them.
const ASCII_SYMBOL = /[^0-9A-Za-z\u0080-\uFFFF]/;

/** Translation keys, each shown next to what it is about. */
type FormErrors = {
  name?: string | undefined;
  tag?: string | undefined;
  form?: string | undefined;
};

/** Counted by character, as the server does, not by UTF-16 unit. */
const lengthOf = (value: string) => [...value].length;

/** What still keeps the player from founding, as a translation key. */
function missingKey(name: string, tag: string): string | null {
  if (!name && !tag) return 'alliance.missing_name_and_tag';
  if (lengthOf(name) < NAME.min) return 'alliance.name_short';
  if (ASCII_SYMBOL.test(tag)) return 'alliance.tag_invalid';
  return lengthOf(tag) < TAG.min ? 'alliance.tag_short' : null;
}

function describeFailure(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) return { form: 'errors.network' };
  // Not about the name or the tag: a taken one has its own code, which does not
  // say which of the two it is.
  if (error.code === 'CONFLICT') return { form: 'alliance.create_conflict' };
  if (error.code === 'ALLIANCE_NAME_TAKEN') {
    return {
      name: 'alliance.name_maybe_taken',
      tag: 'alliance.tag_maybe_taken',
      form: 'errors.ALLIANCE_NAME_TAKEN',
    };
  }
  if (error.code !== 'VALIDATION_FAILED') return { form: `errors.${error.code}` };

  // The contract names the field but not the rule, so the message is the whole rule.
  const fields = (error.details?.['fields'] ?? {}) as Record<string, unknown>;
  const errors: FormErrors = {
    name: fields['name'] ? 'alliance.name_hint' : undefined,
    tag: fields['tag'] ? 'alliance.tag_hint' : undefined,
  };
  return errors.name || errors.tag ? errors : { form: 'errors.VALIDATION_FAILED' };
}

type CreateAllianceFormProps = {
  tagInput: RefObject<TextInput | null>;
  showAction: () => void;
};

export function CreateAllianceForm({ tagInput, showAction }: CreateAllianceFormProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const createAlliance = useCreateAlliance();
  const isSending = useRef(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { isPending } = createAlliance;
  const missing = missingKey(name.trim(), tag.trim());
  function counter(value: string, max: number) {
    if (!value) return null;
    const count = lengthOf(value);
    return (
      <Text
        variant={isTablet ? 'body' : 'caption'}
        color={count >= max ? theme.color.text.primary : theme.color.text.secondary}
        style={{ marginEnd: theme.spacing.md, fontVariant: ['tabular-nums'] }}
      >
        {`${count}/${max}`}
      </Text>
    );
  }

  const styles = StyleSheet.create({
    form: { gap: isTablet ? theme.spacing.lg : theme.spacing.md },
    // Side by side on a tablet: the tag holds five characters, the name up to 32.
    fields: isTablet
      ? { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.lg }
      : { gap: theme.spacing.md },
    name: isTablet ? { flex: 2 } : {},
    tag: isTablet ? { flex: 1 } : {},
    action: { gap: theme.spacing.sm },
  });

  /** What still stands once a field is edited. A refusal of the pair falls with either one. */
  function keepError(field: 'name' | 'tag') {
    setErrors((current) => (current.form ? {} : { [field]: current[field] }));
  }

  function found() {
    // The ref closes the gap between a tap and the render that disables the button.
    if (missing || isSending.current) return;

    isSending.current = true;
    setErrors({});
    createAlliance.mutate(
      { name: name.trim(), tag: tag.trim() },
      {
        onError: (error) => setErrors(describeFailure(error)),
        onSettled: () => {
          isSending.current = false;
        },
      },
    );
  }

  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" variant={isTablet ? 'title' : 'heading'}>
        {t('alliance.create_title')}
      </Text>
      <View testID="alliance-fields" style={styles.fields}>
        <View style={styles.name}>
          <TextField
            isLarge={isTablet}
            label={t('alliance.name_label')}
            hint={t('alliance.name_hint')}
            error={errors.name && t(errors.name)}
            aria-invalid={Boolean(errors.name)}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!isPending}
            maxLength={NAME.max}
            trailing={counter(name, NAME.max)}
            onChangeText={(value) => {
              setName(value);
              keepError('tag');
            }}
            onSubmitEditing={() => tagInput.current?.focus()}
            placeholder={t('alliance.name_placeholder')}
            returnKeyType="next"
            submitBehavior="submit"
            value={name}
          />
        </View>
        <View style={styles.tag}>
          <TextField
            ref={tagInput}
            isLarge={isTablet}
            label={t('alliance.tag_label')}
            hint={t('alliance.tag_hint')}
            error={errors.tag && t(errors.tag)}
            aria-invalid={Boolean(errors.tag)}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!isPending}
            maxLength={TAG.max}
            trailing={counter(tag, TAG.max)}
            onChangeText={(value) => {
              setTag(value.toUpperCase());
              keepError('name');
            }}
            onFocus={showAction}
            onSubmitEditing={found}
            placeholder={t('alliance.tag_placeholder')}
            returnKeyType="done"
            value={tag}
          />
        </View>
      </View>
      <View style={styles.action}>
        {errors.form && (
          <View onLayout={showAction}>
            <ActionError isLarge={isTablet} message={t(errors.form)} />
          </View>
        )}
        {missing && (
          <Text
            variant={isTablet ? 'heading' : 'label'}
            color={theme.color.text.secondary}
            style={{ fontWeight: theme.typography.label.weight }}
          >
            {t(missing)}
          </Text>
        )}
        <Button
          isLarge={isTablet}
          title={t(isPending ? 'alliance.creating' : 'alliance.create_cta')}
          accessibilityHint={missing ? t(missing) : undefined}
          loading={isPending}
          disabled={missing !== null}
          onPress={found}
        />
      </View>
    </View>
  );
}
