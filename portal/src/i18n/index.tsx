import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getSiteConfig, type SiteConfig, type UiLocale } from '../siteConfig';
import { en } from './en';
import { zh, type ZhDictionary } from './zh';

export const PORTAL_LOCALE_STORAGE_KEY = 'zeru_portal_locale';

interface I18nContextValue {
  locale: UiLocale;
  setLocale: (next: UiLocale) => void;
  toggleLocale: () => void;
  t: ZhDictionary;
  site: SiteConfig;
}

const DICTIONARIES: Record<UiLocale, ZhDictionary> = {
  'zh-CN': zh,
  en,
};

function readStoredLocale(fallback: UiLocale): UiLocale {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(PORTAL_LOCALE_STORAGE_KEY);
      if (saved === 'en' || saved === 'zh-CN') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access failures in sandboxed environments
  }
  return fallback;
}

function writeStoredLocale(locale: UiLocale): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PORTAL_LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Ignore storage access failures
  }
}

export function getActiveLocale(): UiLocale {
  const site = getSiteConfig();
  return readStoredLocale(site.defaultLocale);
}

export function getDictionary(locale: UiLocale): ZhDictionary {
  return DICTIONARIES[locale] ?? zh;
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface I18nProviderProps {
  children: ReactNode;
  initialLocale?: UiLocale;
}

export function I18nProvider({ children, initialLocale }: I18nProviderProps) {
  const site = getSiteConfig();
  const [locale, setLocaleState] = useState<UiLocale>(
    () => initialLocale ?? readStoredLocale(site.defaultLocale),
  );

  const setLocale = useCallback((next: UiLocale) => {
    setLocaleState(next);
    writeStoredLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: UiLocale = prev === 'en' ? 'zh-CN' : 'en';
      writeStoredLocale(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      const dict = getDictionary(locale);
      document.title =
        locale === 'en'
          ? `${dict.account.title} — ${dict.brand.full}`
          : `${dict.brand.name}账号与订阅 — ${dict.brand.full}`;
    }
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: getDictionary(locale),
      site,
    }),
    [locale, setLocale, toggleLocale, site],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  const site = getSiteConfig();
  const locale = readStoredLocale(site.defaultLocale);
  return {
    locale,
    setLocale: writeStoredLocale,
    toggleLocale: () => {
      writeStoredLocale(locale === 'en' ? 'zh-CN' : 'en');
    },
    t: getDictionary(locale),
    site,
  };
}
