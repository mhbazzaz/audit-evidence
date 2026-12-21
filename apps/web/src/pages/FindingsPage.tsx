import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useTodayDateFilters } from '../lib/filters';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { DateInput, Empty, ErrorText, FilterBar, FilterField, LoadingBlock, PageHeader, Pagination, Status, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const STATUSES = ['', 'OPEN', 'IN_REMEDIATION', 'PENDING_VALIDATION', 'CLOSED'];

export function FindingsPage() {
  const { t, status } = useI18n();
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const dates = useTodayDateFilters();
  const query = useQuery({
    queryKey: ['findings', statusFilter, dates.from, dates.to, dates.active, page],
    queryFn: () =>
      api<Paged<{ id: string; description: string; severity: string; status: string; audit: { name: string } }>>(
        listPath('/findings', {
          page,
          pageSize: LIST_PAGE_SIZE,
          status: statusFilter,
          from: dates.active ? dates.from : undefined,
          to: dates.active ? dates.to : undefined,
        }),
      ),
  });
  return (
    <div>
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
        <FilterField label={t('dueFrom')}>
          <DateInput
            value={dates.from}
            onChange={(event) => {
              dates.setFrom(event.target.value);
              setPage(1);
            }}
          />
        </FilterField>
        <FilterField label={t('dueTo')}>
          <DateInput
            value={dates.to}
            onChange={(event) => {
              dates.setTo(event.target.value);
              setPage(1);
            }}
          />
        </FilterField>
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
      {query.isLoading ? <LoadingBlock label={t('loadingFindings')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? <Empty title={t('noFindings')} /> : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('finding'), t('audit'), t('severity'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/findings/${item.id}`}>{item.description}</Link>
                </td>
                <td>{item.audit.name}</td>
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
