import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { DemoLocale } from '../types';
import { en } from './en';
import { zh, type MessageKey } from './zh';

const dictionaries: Record<DemoLocale, Record<MessageKey, string>> = {
  'zh-CN': zh,
  en,
};

export function translate(
  locale: DemoLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  let text = dictionaries[locale][key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${name}\\}`, 'g'), String(value));
    }
  }
  return text;
}

export function detectInitialLocale(): DemoLocale {
  const configured = import.meta.env.VITE_DEFAULT_LOCALE;
  if (configured === 'en' || configured === 'zh-CN') return configured;
  return 'zh-CN';
}

interface I18nValue {
  locale: DemoLocale;
  setLocale: (locale: DemoLocale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  intlLocale: string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale?: DemoLocale;
  children: ReactNode;
}) {
  const [locale, setLocale] = useState<DemoLocale>(initialLocale ?? detectInitialLocale());

  useEffect(() => {
    document.documentElement.lang = locale;
    // Keep the browser tab in step with the in-page language switch.
    document.title = translate(locale, 'brand.pageTitle');
  }, [locale]);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale: () => setLocale((current) => (current === 'en' ? 'zh-CN' : 'en')),
      t,
      intlLocale: locale === 'en' ? 'en-US' : 'zh-CN',
    }),
    [locale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}

export type { MessageKey };
