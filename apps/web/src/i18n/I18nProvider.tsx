import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { dictionaries, type Locale, type MessageKey } from './messages';

const LANG_KEY = 'aem.lang';

type Vars = Record<string, string | number>;

type I18nValue = {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  status: (value: string) => string;
  formatDate: (value: string | Date | null | undefined) => string;
  formatDateTime: (value: string | Date) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  return localStorage.getItem(LANG_KEY) === 'fa' ? 'fa' : 'en';
}

export function applyDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'fa' ? 'rtl' : 'ltr';
  document.documentElement.dataset.locale = locale;
}

function interpolate(template: string, vars?: Vars) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale());

  useEffect(() => {
    applyDocumentLocale(locale);
    localStorage.setItem(LANG_KEY, locale);
  }, [locale]);

  const value = useMemo<I18nValue>(() => {
    const dict = dictionaries[locale];
    const t = (key: MessageKey, vars?: Vars) => interpolate(dict[key] ?? dictionaries.en[key] ?? key, vars);
    return {
      locale,
      dir: locale === 'fa' ? 'rtl' : 'ltr',
      setLocale: (next) => {
        localStorage.setItem(LANG_KEY, next);
        applyDocumentLocale(next);
        setLocaleState(next);
        void client.invalidateQueries();
      },
      t,
      status: (value) => (value in dict ? dict[value as MessageKey] : value.replaceAll('_', ' ')),
      formatDate: (value) => {
        if (!value) return '—';
        return new Date(value).toLocaleDateString(locale === 'fa' ? 'fa-IR' : 'en-GB');
      },
      formatDateTime: (value) => new Date(value).toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-GB'),
    };
  }, [client, locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('I18nProvider is required');
  return value;
}
