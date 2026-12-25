import { CreateDialog } from '../components/CreateDialog';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { todayIso } from '../lib/dates';
import { useDateFilters } from '../lib/filters';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import {
  DateInput,
  DateRangeFilters,
  Empty,
  ErrorText,
  FilterBar,
  FilterField,
  FormField,
  LoadingBlock,
  PageHeader,
  Pagination,
  Status,
  Table,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function AuditsPage() {
  const { t, status, formatDate, formatNumber } = useI18n();
  const access = useAccess();
  const canCreate = access.can('audit.create');
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const dates = useDateFilters();
  const query = useQuery({
    queryKey: ['audits', q, statusFilter, dates.from, dates.to, page],
    queryFn: () =>
      api<
        Paged<{
          id: string;
          name: string;
          status: string;
          startsOn: string;
          endsOn: string;
          owner: { displayName: string };
          _count: { requests: number; findings: number };
        }>
      >(
        listPath('/audits', {
          page,
          pageSize: LIST_PAGE_SIZE,
          q,
          status: statusFilter,
          from: dates.from,
          to: dates.to,
        }),
      ),
  });
  const create = useMutation({
    mutationFn: (body: { name: string; scope: string; startsOn: string; endsOn: string }) =>
      api('/audits', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['audits'] }),
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await create.mutateAsync({
        name: String(data.get('name')),
        scope: String(data.get('scope')),
        startsOn: String(data.get('startsOn')),
        endsOn: String(data.get('endsOn')),
      });
      form.reset();
      form.closest('dialog')?.close();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="register-workspace">
      <PageHeader
        title={t('audits')}
        scope={t('auditsScope')}
        actions={
          canCreate ? (
            <>
              <CreateDialog title={t('createAudit')} busy={create.isPending} onOpen={() => setError(null)}>
                <form onSubmit={onSubmit} className="panel h-fit">
                  <FormField id="name" label={t('name')}>
                    <input id="name" name="name" required className="field" />
                  </FormField>
                  <FormField id="scope" label={t('scope')}>
                    <textarea id="scope" name="scope" required className="field" />
                  </FormField>
                  <FormField id="startsOn" label={t('start')}>
                    <DateInput id="startsOn" name="startsOn" required defaultValue={todayIso()} />
                  </FormField>
                  <FormField id="endsOn" label={t('end')}>
                    <DateInput id="endsOn" name="endsOn" required defaultValue={todayIso()} />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('saveAudit')}
                  </button>
                </form>
              </CreateDialog>
            </>
          ) : null
        }
      />
      <FilterBar>
        <FilterField label={t('filterAudits')}>
          <input
            className="field"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder={t('name')}
            aria-label={t('filterAudits')}
          />
        </FilterField>
        <FilterField label={t('status')}>
          <select
            className="field"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            aria-label={t('filterAuditsByStatus')}
          >
            {['', 'PLANNED', 'IN_PROGRESS', 'FIELDWORK', 'REPORTING', 'CLOSED'].map((item) => (
              <option key={item || 'all'} value={item}>
                {item ? status(item) : t('allStatuses')}
              </option>
            ))}
          </select>
        </FilterField>
        <DateRangeFilters
          fromLabel={t('fromDate')}
          toLabel={t('toDate')}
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
            setQ('');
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
      {query.isLoading ? <LoadingBlock label={t('loadingAudits')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? <Empty title={t('noAudits')} /> : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('name'), t('owner'), t('startsOn'), t('endsOn'), t('requests'), t('findings'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/audits/${item.id}`}>{item.name}</Link>
                </td>
                <td className="meta">{item.owner.displayName}</td>
                <td className="tabular">{formatDate(item.startsOn)}</td>
                <td className="tabular">{formatDate(item.endsOn)}</td>
                <td className="tabular">{formatNumber(item._count.requests)}</td>
                <td className="tabular">{formatNumber(item._count.findings)}</td>
                <td>
                  <Status value={item.status} />
                </td>
              </tr>
            ))}
          </Table>
          <Pagination
            page={query.data.page}
            pageCount={query.data.pageCount}
            total={query.data.total}
            onPage={setPage}
          />
        </>
      ) : null}
    </div>
  );
}
