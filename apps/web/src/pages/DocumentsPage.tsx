import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useTodayDateFilters } from '../lib/filters';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { DateInput, Empty, ErrorText, FilterBar, FilterField, FormField, LoadingBlock, PageHeader, Pagination, Status, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function DocumentsPage() {
  const { t } = useI18n();
  const access = useAccess();
  const canManage = access.can('document.manage');
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dates = useTodayDateFilters();
  const query = useQuery({
    queryKey: ['documents', q, dates.from, dates.to, dates.active, page],
    queryFn: () =>
      api<Paged<{ id: string; title: string; status: string; currentVersion: number }>>(
        listPath('/documents', {
          page,
          pageSize: LIST_PAGE_SIZE,
          q,
          from: dates.active ? dates.from : undefined,
          to: dates.active ? dates.to : undefined,
        }),
      ),
  });
  const upload = useMutation({
    mutationFn: (form: FormData) => api('/documents', { method: 'POST', body: form }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['documents'] }),
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await upload.mutateAsync(new FormData(form));
      form.reset();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className={canManage ? 'work-grid' : undefined}>
      <div>
        <PageHeader title={t('documents')} scope={t('documentsScope')} />
        <FilterBar>
          <FilterField label={t('filterDocuments')}>
            <input
              className="field"
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
              placeholder={t('title')}
              aria-label={t('filterDocuments')}
            />
          </FilterField>
          <FilterField label={t('updatedFrom')}>
            <DateInput
              value={dates.from}
              onChange={(event) => {
                dates.setFrom(event.target.value);
                setPage(1);
              }}
            />
          </FilterField>
          <FilterField label={t('updatedTo')}>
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
              setQ('');
              dates.reset();
              setPage(1);
            }}
          >
            {t('clearFilters')}
          </button>
        </FilterBar>
        {query.isLoading ? <LoadingBlock label={t('loadingDocuments')} /> : null}
        <ErrorText error={query.error} />
        {query.data?.items.length === 0 ? <Empty title={t('noDocuments')} action={t('uploadHint')} /> : null}
        {query.data && query.data.items.length > 0 ? (
          <>
            <Table headers={[t('title'), t('version'), t('status')]}>
              {query.data.items.map((item) => (
                <tr key={item.id} className="border-b border-[var(--rule)]">
                  <td>
                    <Link to={`/documents/${item.id}`}>{item.title}</Link>
                  </td>
                  <td className="tabular">{item.currentVersion}</td>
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
      {canManage ? (
      <form onSubmit={onSubmit} className="panel h-fit">
        <h3>{t('uploadDocument')}</h3>
        <FormField id="title" label={t('title')}>
          <input id="title" name="title" className="field" />
        </FormField>
        <FormField id="file" label={t('file')}>
          <input id="file" name="file" type="file" required className="field" />
        </FormField>
        <ErrorText error={error} />
        <button className="btn-primary" type="submit">{t('uploadDocument')}</button>
      </form>
      ) : null}
    </div>
  );
}
