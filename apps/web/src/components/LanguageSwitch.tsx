import { useI18n } from '../i18n/I18nProvider';

export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={t('language')}>
      <button type="button" className="btn" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>
        {t('english')}
      </button>
      <button type="button" className="btn" aria-pressed={locale === 'fa'} onClick={() => setLocale('fa')}>
        {t('persian')}
      </button>
    </div>
  );
}
