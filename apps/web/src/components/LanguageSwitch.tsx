import { useI18n } from '../i18n/I18nProvider';

export function LanguageSwitch() {
  const { locale, setLocale } = useI18n();
  const next = locale === 'en' ? 'fa' : 'en';
  return (
    <button type="button" className="lang-switch" onClick={() => setLocale(next)}>
      <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </svg>
      <span lang={next} dir="auto">{next === 'fa' ? 'فارسی' : 'English'}</span>
    </button>
  );
}
