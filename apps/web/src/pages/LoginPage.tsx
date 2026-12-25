import { AuditMark, ToolIcon } from '../components/icons';
import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginWithPassword } from '../lib/api';
import { FormField } from '../components/ui';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { useI18n } from '../i18n/I18nProvider';

export function LoginPage() {
  const [visible, setVisible] = useState(false);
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
          <AuditMark />
          <p className="brand-org">{t('brandTitle')}</p>
        </div>
        <h1 className="mt-5 text-[36px] font-[600] tracking-[-0.03em]">{t('evidenceDesk')}</h1>
        <p className="mt-3 max-w-md login-lead">{t('loginLead')}</p>
        <ul className="login-points">
          <li>
            <strong>{t('workingRecord')}</strong>
            <span>{t('workingRecordBody')}</span>
          </li>
          <li>
            <strong>{t('review')}</strong>
            <span>{t('reviewBody')}</span>
          </li>
          <li>
            <strong>{t('reports')}</strong>
            <span>{t('reportsBody')}</span>
          </li>
        </ul>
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
          <div className="password-field">
            <input
              id="password"
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              className="field"
              required
            />
            <button
              type="button"
              className="tool"
              aria-pressed={visible}
              aria-label={visible ? t('hidePassword') : t('showPassword')}
              onClick={() => setVisible(!visible)}
            >
              <ToolIcon name="eye" />
            </button>
          </div>
        </FormField>
        {error ? (
          <p role="alert" className="text-[var(--danger)]">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? t('signingIn') : t('signIn')}
        </button>
        {import.meta.env.DEV && <p className="text-[13px] text-[var(--muted)]">{t('demoUsers')}</p>}
      </form>
    </div>
  );
}
