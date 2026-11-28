// App localization (English, German, Japanese, French).
//
// - Language follows the phone's language, unless the user picks one in
//   Settings → Language (saved on the device).
// - English is the fallback for any missing key.
// - `t` can be imported anywhere (components, utils, alerts, notifications).
//   The root layout remounts the navigator when the language changes, so every
//   screen re-renders with the new language.
import 'intl-pluralrules';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import de from './locales/de.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import ja from './locales/ja.json';

export const SUPPORTED_LANGUAGES = ['en', 'de', 'ja', 'fr'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];
export type LanguageSetting = AppLanguage | 'system';

/** Language names, always shown in their own language. */
export const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: 'English',
  de: 'Deutsch',
  ja: '日本語',
  fr: 'Français',
};

const LANGUAGE_KEY = 'spendler_language';

/** Emitted on the i18n instance when the user picks a language in Settings. */
export const APP_LANGUAGE_CHANGED = 'appLanguageChanged';

const DEFAULT_REGION: Record<AppLanguage, string> = {
  en: 'US',
  de: 'DE',
  ja: 'JP',
  fr: 'FR',
};

function isSupported(code: string | null | undefined): code is AppLanguage {
  return !!code && (SUPPORTED_LANGUAGES as readonly string[]).includes(code);
}

/** First phone language we support, else English. */
export function deviceLanguage(): AppLanguage {
  try {
    for (const l of getLocales()) {
      if (isSupported(l.languageCode)) return l.languageCode;
    }
  } catch {
    // ignore
  }
  return 'en';
}

// Dev-only pseudo-localization: accents every letter and makes text ~40%
// longer, so cut-off labels and untranslated (hardcoded) text are easy to spot.
const PSEUDO: Record<string, string> = {
  a: 'á', e: 'ë', i: 'ï', o: 'ö', u: 'ü', A: 'Å', E: 'É', I: 'Î', O: 'Ø', U: 'Û',
  c: 'ç', n: 'ñ', s: 'š', y: 'ý', z: 'ž',
};
let pseudoEnabled = false;
function pseudoize(value: string): string {
  // Keep {{placeholders}} and <tags> untouched.
  const parts = value.split(/(\{\{[^}]+\}\}|<[^>]+>)/g);
  const body = parts
    .map((p) => (p.startsWith('{{') || p.startsWith('<') ? p : p.replace(/[a-zA-Z]/g, (ch) => PSEUDO[ch] ?? ch)))
    .join('');
  const pad = '~'.repeat(Math.ceil(value.length * 0.4));
  return `[${body}${pad}]`;
}

void i18n
  .use({
    type: 'postProcessor',
    name: 'pseudo',
    process: (value: string) => (pseudoEnabled ? pseudoize(value) : value),
  })
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      de: { translation: de },
      ja: { translation: ja },
      fr: { translation: fr },
    },
    lng: deviceLanguage(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
    postProcess: ['pseudo'],
    react: { useSuspense: false },
    showSupportNotice: false,
  });

export default i18n;

/** Translate. Usable outside React components. */
export const t: typeof i18n.t = ((...args: Parameters<typeof i18n.t>) =>
  (i18n.t as any)(...args)) as typeof i18n.t;

/** Current app language. */
export function currentLanguage(): AppLanguage {
  const l = i18n.language?.slice(0, 2);
  return isSupported(l) ? l : 'en';
}

/**
 * BCP-47 locale for number/date formatting, e.g. "de-DE".
 * Uses the phone's region when it matches the app language (de-AT, fr-CH…).
 */
export function appLocale(): string {
  const lang = currentLanguage();
  try {
    for (const l of getLocales()) {
      if (l.languageCode === lang && l.regionCode) return `${lang}-${l.regionCode}`;
    }
  } catch {
    // ignore
  }
  return `${lang}-${DEFAULT_REGION[lang]}`;
}

/** Load the language the user picked (call once at startup). */
export async function loadSavedLanguage(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (__DEV__ && saved === 'pseudo') {
      pseudoEnabled = true;
      await i18n.changeLanguage('en');
      return;
    }
    if (isSupported(saved) && saved !== i18n.language) {
      await i18n.changeLanguage(saved);
    }
  } catch {
    // ignore
  }
}

/** The saved setting: a language, or "system" (follow the phone). */
export async function getLanguageSetting(): Promise<LanguageSetting | 'pseudo'> {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (__DEV__ && saved === 'pseudo') return 'pseudo';
    if (isSupported(saved)) return saved;
  } catch {
    // ignore
  }
  return 'system';
}

/** Change the app language ("system" follows the phone's language). */
export async function setLanguageSetting(setting: LanguageSetting | 'pseudo'): Promise<void> {
  pseudoEnabled = __DEV__ && setting === 'pseudo';
  if (setting === 'system') {
    await AsyncStorage.removeItem(LANGUAGE_KEY);
    await i18n.changeLanguage(deviceLanguage());
    i18n.emit(APP_LANGUAGE_CHANGED);
    return;
  }
  await AsyncStorage.setItem(LANGUAGE_KEY, setting);
  await i18n.changeLanguage(setting === 'pseudo' ? 'en' : setting);
  i18n.emit(APP_LANGUAGE_CHANGED);
}

/**
 * Translate a default category / parent category / account name that is stored
 * in English in the database. Names the user typed themselves come back unchanged.
 */
export function defaultName(name: string | null | undefined): string {
  if (!name) return name ?? '';
  const key = `defaults.${name}`;
  return i18n.exists(key, { lng: 'en' }) ? t(key) : name;
}
