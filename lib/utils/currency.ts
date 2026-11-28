import { appLocale, currentLanguage, t } from '@/lib/i18n';

export type CurrencyInfo = {
  code: string;
  symbol: string;
  locale: string;
  name: string;
};

export const CURRENCIES: Record<string, CurrencyInfo> = {
  USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar' },
  EUR: { code: 'EUR', symbol: '\u20AC', locale: 'de-DE', name: 'Euro' },
  GBP: { code: 'GBP', symbol: '\u00A3', locale: 'en-GB', name: 'British Pound' },
  INR: { code: 'INR', symbol: '\u20B9', locale: 'en-IN', name: 'Indian Rupee' },
  JPY: { code: 'JPY', symbol: '\u00A5', locale: 'ja-JP', name: 'Japanese Yen' },
  AUD: { code: 'AUD', symbol: 'A$', locale: 'en-AU', name: 'Australian Dollar' },
  CAD: { code: 'CAD', symbol: 'C$', locale: 'en-CA', name: 'Canadian Dollar' },
  CNY: { code: 'CNY', symbol: '\u00A5', locale: 'zh-CN', name: 'Chinese Yuan' },
  KRW: { code: 'KRW', symbol: '\u20A9', locale: 'ko-KR', name: 'South Korean Won' },
  BRL: { code: 'BRL', symbol: 'R$', locale: 'pt-BR', name: 'Brazilian Real' },
  CHF: { code: 'CHF', symbol: 'CHF', locale: 'de-CH', name: 'Swiss Franc' },
  SEK: { code: 'SEK', symbol: 'kr', locale: 'sv-SE', name: 'Swedish Krona' },
  NOK: { code: 'NOK', symbol: 'kr', locale: 'nb-NO', name: 'Norwegian Krone' },
  DKK: { code: 'DKK', symbol: 'kr', locale: 'da-DK', name: 'Danish Krone' },
  NZD: { code: 'NZD', symbol: 'NZ$', locale: 'en-NZ', name: 'New Zealand Dollar' },
  SGD: { code: 'SGD', symbol: 'S$', locale: 'en-SG', name: 'Singapore Dollar' },
  HKD: { code: 'HKD', symbol: 'HK$', locale: 'en-HK', name: 'Hong Kong Dollar' },
  MXN: { code: 'MXN', symbol: 'MX$', locale: 'es-MX', name: 'Mexican Peso' },
  ZAR: { code: 'ZAR', symbol: 'R', locale: 'en-ZA', name: 'South African Rand' },
  THB: { code: 'THB', symbol: '\u0E3F', locale: 'th-TH', name: 'Thai Baht' },
  PHP: { code: 'PHP', symbol: '\u20B1', locale: 'en-PH', name: 'Philippine Peso' },
  IDR: { code: 'IDR', symbol: 'Rp', locale: 'id-ID', name: 'Indonesian Rupiah' },
  MYR: { code: 'MYR', symbol: 'RM', locale: 'ms-MY', name: 'Malaysian Ringgit' },
  AED: { code: 'AED', symbol: 'AED', locale: 'ar-AE', name: 'UAE Dirham' },
  SAR: { code: 'SAR', symbol: 'SAR', locale: 'ar-SA', name: 'Saudi Riyal' },
};

/** Currency name in the app language, e.g. "US-Dollar" / "米ドル". */
export function currencyName(code: string): string {
  return t(`currencies.${code}`, { defaultValue: CURRENCIES[code]?.name ?? code });
}

export function getCurrencySymbol(code: string): string {
  return CURRENCIES[code]?.symbol ?? '\u20B9';
}

// Currencies that are normally shown without decimals
const NO_DECIMALS = new Set(['JPY', 'KRW', 'IDR']);

/** Put the currency symbol where the app language expects it: "$12" vs "12 €". */
export function withSymbol(num: string, symbol: string): string {
  const lang = currentLanguage();
  return lang === 'de' || lang === 'fr' ? `${num}\u00A0${symbol}` : symbol + num;
}

/** Format a plain number in the app's language (1,234.5 / 1.234,5 / 1 234,5). */
export function formatNumber(value: number, maxDecimals = 2, minDecimals = 0): string {
  return value.toLocaleString(appLocale(), {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: Math.max(maxDecimals, minDecimals),
  });
}

/** "$12", "$12.50" (never "$12.5"), "12,50 €", "¥1,235" */
export function formatCurrency(amount: number, code: string): string {
  const abs = Math.abs(amount);
  const symbol = CURRENCIES[code]?.symbol ?? code;
  if (NO_DECIMALS.has(code)) return withSymbol(formatNumber(abs, 0), symbol);
  const whole = Math.abs(abs - Math.round(abs)) < 0.005;
  return withSymbol(whole ? formatNumber(Math.round(abs), 0) : formatNumber(abs, 2, 2), symbol);
}

export function formatCurrencyCompact(amount: number, code: string): string {
  const abs = Math.abs(amount);
  const symbol = CURRENCIES[code]?.symbol ?? code;
  const lang = currentLanguage();

  if (lang === 'ja') {
    // Japanese groups by 10,000 (万) and 100,000,000 (億)
    if (abs >= 100_000_000) return withSymbol(formatNumber(abs / 100_000_000, 1) + '億', symbol);
    if (abs >= 10_000) return withSymbol(formatNumber(abs / 10_000, 1) + '万', symbol);
    return formatCurrency(amount, code);
  }

  const units: Record<string, [string, string]> = {
    en: ['k', 'M'],
    de: ['\u00A0Tsd.', '\u00A0Mio.'],
    fr: ['\u00A0k', '\u00A0M'],
  };
  const [k, m] = units[lang] ?? units.en;
  if (abs >= 1_000_000) return withSymbol(formatNumber(abs / 1_000_000, 1) + m, symbol);
  if (abs >= 1_000) return withSymbol(formatNumber(Math.round(abs / 1_000), 0) + k, symbol);

  return formatCurrency(amount, code);
}

/**
 * Parse an amount typed by the user. Accepts "12.50", "12,50", "1.234,50",
 * "1,234.50" and "1 234,50". Returns NaN if it isn't a number.
 */
export function parseAmount(input: string): number {
  let s = (input ?? '').replace(/[\s\u00A0\u202F']/g, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot !== -1 && lastComma !== -1) {
    // Whichever comes last is the decimal separator
    const dec = lastDot > lastComma ? '.' : ',';
    const thou = dec === '.' ? ',' : '.';
    s = s.split(thou).join('').replace(dec, '.');
  } else if (lastComma !== -1) {
    // German/French: a comma is the decimal separator ("12,50").
    // English/Japanese: "1,234" is thousands, "12,5" is still read as a decimal.
    const parts = s.split(',');
    const lang = currentLanguage();
    const commaIsDecimal = lang === 'de' || lang === 'fr' || (parts.length === 2 && parts[1].length !== 3);
    s = commaIsDecimal && parts.length === 2 ? parts.join('.') : parts.join('');
  }
  return parseFloat(s);
}
