import type { Locale } from '@castleroyale/localization';

/**
 * A whole number with thousands separated the way the interface language writes them.
 *
 * Not `Intl.NumberFormat`: in Spanish it leaves four-digit numbers ungrouped, so
 * "6800" and "25.000.000" would sit on the same screen.
 */
export function formatInteger(value: number, locale: Locale): string {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+$)/g, locale === 'en' ? ',' : '.');
}
