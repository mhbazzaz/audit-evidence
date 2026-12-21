import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginWithPassword } from '../lib/api';
import { FormField } from '../components/ui';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { useI18n } from '../i18n/I18nProvider';

export function LoginPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await loginWithPassword(String(data.get('username')), String(data.get('password')));
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('signInFailed'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="login-stage page-enter">
      <section className="login-ledger">
        <div className="brand-lockup">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="3" y="3" width="26" height="26" rx="7" fill="var(--action)" />
            <path d="M10 16.5 14 20.5 22.5 11.5" fill="none" stroke="var(--action-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="brand-org">{t('demoBank')}</p>
        </div>
        <h1 className="mt-5 text-[36px] font-[600] tracking-[-0.03em]">{t('evidenceDesk')}</h1>
        <p className="mt-3 max-w-md text-muted">{t('loginLead')}</p>
        <dl className="mt-8 grid gap-4">
          <div>
            <dt>{t('workingRecord')}</dt>
            <dd>{t('workingRecordBody')}</dd>
          </div>
          <div>
            <dt>{t('review')}</dt>
            <dd>{t('reviewBody')}</dd>
          </div>
          <div>
            <dt>{t('reports')}</dt>
            <dd>{t('reportsBody')}</dd>
          </div>
        </dl>
      </section>
      <form onSubmit={onSubmit} className="login-card">
        <LanguageSwitch />
        <p className="brand-org">{t('organizationAccount')}</p>
        <h2 className="text-[24px] font-[600] tracking-[-0.03em]">{t('signInTitle')}</h2>
        <p className="text-[var(--muted)]">{t('tenantAccess')}</p>
        <FormField id="username" label={t('username')}>
          <input id="username" name="username" autoComplete="username" className="field" required />
        </FormField>
        <FormField id="password" label={t('password')}>
          <input id="password" name="password" type="password" autoComplete="current-password" className="field" required />
        </FormField>
        {error ? <p className="text-[var(--danger)]">{error}</p> : null}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? t('signingIn') : t('signIn')}
        </button>
        <p className="text-[13px] text-[var(--muted)]">{t('demoUsers')}</p>
      </form>
    </div>
  );
}
