import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';

import { useTranslation } from '../src/i18n/useTranslation';

const mockGetLocales = jest.fn();
jest.mock('expo-localization', () => ({ getLocales: () => mockGetLocales() }));

// ErrorCode exists only as a type, so the list is read from the generated file.
// `contracts:check` keeps that file in step with openapi.yaml.
const generated = readFileSync(
  join(__dirname, '../../../packages/contracts/src/generated/api.ts'),
  'utf-8',
);
const union = /\bErrorCode: ((?:"[A-Z_]+"(?: \| )?)+);/.exec(generated)?.[1] ?? '';
const codes = [...union.matchAll(/"([A-Z_]+)"/g)].map((match) => match[1] as string);

describe('error messages', () => {
  it('reads the error codes out of the contract', () => {
    expect(codes).toContain('SERVER_ERROR');
    expect(codes).toContain('PURCHASE_VERIFICATION_FAILED');
  });

  it.each(SUPPORTED_LOCALES)('has a message for every contract error code in %s', (locale) => {
    const errors: Record<string, string> = CATALOGUES[locale].errors;

    expect(codes.filter((code) => !errors[code]?.trim())).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES)('shows the generic message for an unknown code in %s', (locale) => {
    mockGetLocales.mockReturnValue([{ languageTag: locale }]);
    const { t } = useTranslation();

    expect(t('errors.CODE_FROM_A_NEWER_SERVER')).toBe(CATALOGUES[locale].errors.generic);
    expect(t('city.no_such_key')).toBe('city.no_such_key');
  });
});
