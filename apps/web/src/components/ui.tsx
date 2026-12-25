import { Children, cloneElement, isValidElement, type ChangeEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { isPermissionError } from '../lib/access';
import { statusTone } from '../lib/status';
import { DateInput } from './DateField';

export { DateInput, DateTimeInput } from './DateField';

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
  const rows = Children.map(children, (row) => {
    if (!isValidElement<{ children?: ReactNode }>(row) || row.type !== 'tr') return row;
    return cloneElement(
      row,
      {},
      Children.map(row.props.children, (cell, index) =>
        isValidElement<{ 'data-label'?: string }>(cell) && cell.type === 'td'
          ? cloneElement(cell, { 'data-label': headers[index] })
          : cell,
      ),
    );
  });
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
        <tbody className="table-body">{rows}</tbody>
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

export function DateRangeFilters({
  fromLabel,
  toLabel,
  from,
  to,
  onFrom,
  onTo,
}: {
  fromLabel: string;
  toLabel: string;
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <>
      <FilterField label={fromLabel}>
        <DateInput optional value={from} onChange={(event: ChangeEvent<HTMLInputElement>) => onFrom(event.target.value)} />
      </FilterField>
      <FilterField label={toLabel}>
        <DateInput optional value={to} onChange={(event: ChangeEvent<HTMLInputElement>) => onTo(event.target.value)} />
      </FilterField>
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
  const { t, formatNumber } = useI18n();
  if (total === 0) return null;
  const pages = pageCount > 0 ? pageCount : 1;
  return (
    <nav className="pagination" aria-label={t('pagination')}>
      <p className="measured">{t('pageOf', { page: formatNumber(page), pages: formatNumber(pages), total: formatNumber(total) })}</p>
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
