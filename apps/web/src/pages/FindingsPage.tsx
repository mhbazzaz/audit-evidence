import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useDateFilters } from '../lib/filters';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { DateRangeFilters, Empty, ErrorText, FilterBar, FilterField, LoadingBlock, PageHeader, Pagination, Status, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const STATUSES = ['', 'OPEN', 'IN_REMEDIATION', 'PENDING_VALIDATION', 'CLOSED'];

export function FindingsPage() {
  const { t, status, formatDate, formatNumber } = useI18n();
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const dates = useDateFilters();
  const query = useQuery({
    queryKey: ['findings', statusFilter, dates.from, dates.to, page],
    queryFn: () =>
      api<Paged<{ id: string; description: string; severity: string; status: string; dueDate: string | null; owner: { displayName: string } | null; audit: { name: string } }>>(
        listPath('/findings', {
          page,
          pageSize: LIST_PAGE_SIZE,
          status: statusFilter,
          from: dates.from,
          to: dates.to,
        }),
      ),
  });
  return (
    <div className="register-workspace">
      <PageHeader title={t('findingsTitle')} scope={t('findingsScope')} />
      <FilterBar>
        <FilterField label={t('status')}>
          <select
            className="field"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            aria-label={t('filterFindingsByStatus')}
          >
            {STATUSES.map((item) => (
              <option key={item || 'all'} value={item}>
                {item ? status(item) : t('allStatuses')}
              </option>
            ))}
          </select>
        </FilterField>
        <DateRangeFilters
          fromLabel={t('dueFrom')}
          toLabel={t('dueTo')}
          from={dates.from}
          to={dates.to}
          onFrom={(value) => {
            dates.setFrom(value);
            setPage(1);
          }}
          onTo={(value) => {
            dates.setTo(value);
            setPage(1);
          }}
        />
        <button
          className="btn"
          type="button"
          onClick={() => {
            setStatusFilter('');
            dates.reset();
            setPage(1);
          }}
        >
          {t('clearFilters')}
        </button>
      </FilterBar>
      {query.data ? (
        <div className="register-strip">
          <div>
            <span>{t('recordsOnFile')}</span>
            <strong>{formatNumber(query.data.total)}</strong>
          </div>
        </div>
      ) : null}
      {query.isLoading ? <LoadingBlock label={t('loadingFindings')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? <Empty title={t('noFindings')} /> : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('finding'), t('audit'), t('owner'), t('dueDate'), t('severity'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/findings/${item.id}`}>{item.description}</Link>
                </td>
                <td>{item.audit.name}</td>
                <td className="meta">{item.owner?.displayName ?? '—'}</td>
                <td className="tabular">{item.dueDate ? formatDate(item.dueDate) : '—'}</td>
                <td>{status(item.severity)}</td>
                <td>
                  <Status value={item.status} />
                </td>
              </tr>
            ))}
          </Table>
          <Pagination page={query.data.page} pageCount={query.data.pageCount} total={query.data.total} onPage={setPage} />
        </>
      ) : null}
    </div>
  );
}
