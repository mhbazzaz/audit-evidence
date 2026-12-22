import { useState, type ChangeEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { isPermissionError } from '../lib/access';
import { statusTone } from '../lib/status';
import { gregorianToJalaliInput, jalaliInputToGregorian, normalizeDigits } from '../lib/calendar';

export function PageHeader({ title, scope, actions }: { title: string; scope?: string; actions?: ReactNode }) {
  return (
    <header className="page-hero">
      <div className="page-hero-copy">
        <h2>{title}</h2>
        {scope ? <p>{scope}</p> : null}
      </div>
      {actions ? <div className="page-hero-actions">{actions}</div> : null}
    </header>
  );
}

export function Status({ value }: { value: string }) {
  const { status } = useI18n();
  return <span className={`status-chip ${statusTone(value)}`}>{status(value)}</span>;
}

export function Empty({ title, action }: { title: string; action?: string }) {
  return (
    <div className="panel">
      <p>{title}</p>
      {action ? <p className="mt-2 text-[var(--muted)]">{action}</p> : null}
    </div>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (!error) return null;
  if (isPermissionError(error)) return null;
  return (
    <p role="alert" className="text-[var(--danger)]">
      {error instanceof Error ? error.message : t('somethingWrong')}
    </p>
  );
}

export function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="panel" role="status">
      <p>{label}</p>
      <div className="skeleton mt-3" />
      <div className="skeleton mt-2" />
    </div>
  );
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="table-wrap" tabIndex={0}>
      <table className="data-table w-full border-collapse text-start">
        <thead>
          <tr>
            {headers.map((header, index) => (
              <th scope="col" key={index} className="text-start">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="table-body">{children}</tbody>
      </table>
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="filter-bar">{children}</div>;
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function FormField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export function DateInput({
  id,
  name,
  value,
  defaultValue,
  required,
  onChange,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  required?: boolean;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const { locale, t } = useI18n();
  const jalali = locale === 'fa';
  const [jalaliText, setJalaliText] = useState(() => gregorianToJalaliInput(value ?? defaultValue ?? ''));
  const [gregorian, setGregorian] = useState(value ?? defaultValue ?? '');
  if (!jalali) {
    return (
      <input
        id={id}
        name={name}
        type="date"
        className="field"
        lang="en-GB"
        value={value}
        defaultValue={defaultValue}
        required={required}
        onChange={onChange}
      />
    );
  }
  const shown = value !== undefined ? gregorianToJalaliInput(value) : jalaliText;
  return (
    <>
      <input type="hidden" name={name} value={value ?? gregorian} />
      <input
        id={id}
        className="field"
        lang="fa-IR"
        inputMode="numeric"
        placeholder={t('jalaliPlaceholder')}
        value={shown}
        required={required}
        onChange={(event) => {
          const next = event.target.value;
          setJalaliText(next);
          const converted = jalaliInputToGregorian(next);
          if (!converted) return;
          setGregorian(converted);
          onChange?.({
            ...event,
            target: { ...event.target, value: converted },
            currentTarget: { ...event.currentTarget, value: converted },
          } as ChangeEvent<HTMLInputElement>);
        }}
        onBlur={() => {
          const converted = jalaliInputToGregorian(normalizeDigits(jalaliText));
          if (!converted) return;
          setJalaliText(gregorianToJalaliInput(converted));
          setGregorian(converted);
        }}
      />
    </>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const { t } = useI18n();
  if (total === 0) return null;
  const pages = pageCount > 0 ? pageCount : 1;
  return (
    <nav className="pagination" aria-label={t('pagination')}>
      <p className="measured">{t('pageOf', { page, pages, total })}</p>
      <div className="pagination-actions">
        <button className="btn" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t('previous')}
        </button>
        <button className="btn" type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          {t('next')}
        </button>
      </div>
    </nav>
  );
}
