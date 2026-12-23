import { getLocales } from 'expo-localization';
import { CATALOGUES, resolveLocale } from '@castleroyale/localization';

export type TranslateFn = (key: string, values?: Record<string, string | number>) => string;

export function useTranslation() {
  const locales = getLocales();
  const languageTag = locales && locales.length > 0 ? locales[0].languageTag : undefined;
  const locale = resolveLocale(languageTag);

  const find = (key: string) =>
    key.split('.').reduce((o: unknown, i: string) => (o as Record<string, unknown>)?.[i], CATALOGUES[locale]);

  const t = (key: string, values: Record<string, string | number> = {}) => {
    // The server may send an error code newer than this build. Codes are
    // additive (docs/api/versioning.md), so an unknown one is not a bug to show.
    const value = find(key) ?? (key.startsWith('errors.') ? find('errors.generic') : undefined);
    if (typeof value !== 'string') return key;

    return value.replace(/\{(\w+)\}/g, (match, name: string) => (
      name in values ? String(values[name]) : match
    ));
  };

  return { t, locale };
}
