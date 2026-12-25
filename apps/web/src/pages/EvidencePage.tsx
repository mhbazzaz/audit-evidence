import { CreateDialog } from '../components/CreateDialog';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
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

const STATUSES = ['', 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'EXPIRED', 'ARCHIVED'];

export function EvidencePage() {
  const { t, status, formatDate, formatNumber, formatPlain } = useI18n();
  const access = useAccess();
  const canCreate = access.can('evidence.create');
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const dates = useDateFilters();
  const query = useQuery({
    queryKey: ['evidence', q, statusFilter, dates.from, dates.to, page],
    queryFn: () =>
      api<
        Paged<{
          id: string;
          title: string;
          status: string;
          validUntil: string | null;
          owner: { displayName: string };
          controls: Array<{ control: { code: string } }>;
          documents: Array<{ document: { title: string; currentVersion: number } }>;
        }>
      >(
        listPath('/evidence', {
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
    mutationFn: (body: { title: string; description?: string; validFrom?: string; validUntil?: string }) =>
      api<{ id: string }>('/evidence', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (created) => {
      client.invalidateQueries({ queryKey: ['evidence'] });
      navigate(`/evidence/${created.id}`);
    },
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await create.mutateAsync({
        title: String(data.get('title')),
        description: String(data.get('description') ?? ''),
        validFrom: String(data.get('validFrom') || '') || undefined,
        validUntil: String(data.get('validUntil') || '') || undefined,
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
        title={t('evidence')}
        scope={t('evidenceScope')}
        actions={
          canCreate ? (
            <>
              <CreateDialog title={t('createEvidence')} busy={create.isPending} onOpen={() => setError(null)}>
                <form onSubmit={onSubmit} className="panel h-fit">
                  <FormField id="title" label={t('title')}>
                    <input id="title" name="title" required className="field" />
                  </FormField>
                  <FormField id="description" label={t('description')}>
                    <textarea id="description" name="description" className="field" />
                  </FormField>
                  <FormField id="validFrom" label={t('validFrom')}>
                    <DateInput id="validFrom" name="validFrom" defaultValue={todayIso()} />
                  </FormField>
                  <FormField id="validUntil" label={t('validUntil')}>
                    <DateInput id="validUntil" name="validUntil" defaultValue={todayIso(365)} />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('saveDraft')}
                  </button>
                </form>
              </CreateDialog>
            </>
          ) : null
        }
      />
      <FilterBar>
        <FilterField label={t('filterEvidence')}>
          <input
            className="field"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder={t('title')}
            aria-label={t('filterEvidence')}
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
            aria-label={t('filterByStatus')}
          >
            {STATUSES.map((item) => (
              <option key={item || 'all'} value={item}>
                {item ? status(item) : t('allStatuses')}
              </option>
            ))}
          </select>
        </FilterField>
        <DateRangeFilters
          fromLabel={t('validUntilFrom')}
          toLabel={t('validUntilTo')}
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
      {query.isLoading ? <LoadingBlock label={t('loadingEvidence')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? (
        <Empty title={t('noEvidence')} action={canCreate ? t('createEvidenceHint') : undefined} />
      ) : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('title'), t('owner'), t('controls'), t('documents'), t('validUntil'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/evidence/${item.id}`}>{item.title}</Link>
                </td>
                <td className="meta">{item.owner.displayName}</td>
                <td className="tabular">
                  {item.controls.length
                    ? item.controls
                        .slice(0, 2)
                        .map((row) => row.control.code)
                        .join(', ')
                    : '—'}
                  {item.controls.length > 2 ? ` +${formatNumber(item.controls.length - 2)}` : ''}
                </td>
                <td className="meta">
                  {item.documents?.length
                    ? item.documents
                        .slice(0, 1)
                        .map((row) => `${row.document.title} · ${t('version')} ${formatPlain(row.document.currentVersion)}`)
                        .join(', ') + (item.documents.length > 1 ? ` +${formatNumber(item.documents.length - 1)}` : '')
                    : '—'}
                </td>
                <td className="tabular">{item.validUntil ? formatDate(item.validUntil) : '—'}</td>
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
