import { CreateDialog } from '../components/CreateDialog';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useDateFilters } from '../lib/filters';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import {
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

export function DocumentsPage() {
  const { t, formatNumber, formatPlain } = useI18n();
  const access = useAccess();
  const canManage = access.can('document.manage');
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dates = useDateFilters();
  const query = useQuery({
    queryKey: ['documents', q, dates.from, dates.to, page],
    queryFn: () =>
      api<Paged<{ id: string; title: string; status: string; currentVersion: number }>>(
        listPath('/documents', {
          page,
          pageSize: LIST_PAGE_SIZE,
          q,
          from: dates.from,
          to: dates.to,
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
      form.closest('dialog')?.close();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="register-workspace">
      <PageHeader
        title={t('documents')}
        scope={t('documentsScope')}
        actions={
          canManage ? (
            <>
              <CreateDialog title={t('uploadDocument')} busy={upload.isPending} onOpen={() => setError(null)}>
                <form onSubmit={onSubmit} className="panel h-fit">
                  <FormField id="title" label={t('title')}>
                    <input id="title" name="title" className="field" />
                  </FormField>
                  <FormField id="file" label={t('file')}>
                    <input id="file" name="file" type="file" required className="field" />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('uploadDocument')}
                  </button>
                </form>
              </CreateDialog>
            </>
          ) : null
        }
      />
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
        <DateRangeFilters
          fromLabel={t('updatedFrom')}
          toLabel={t('updatedTo')}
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
      {query.isLoading ? <LoadingBlock label={t('loadingDocuments')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? (
        <Empty title={t('noDocuments')} action={canManage ? t('uploadHint') : undefined} />
      ) : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('title'), t('version'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/documents/${item.id}`}>{item.title}</Link>
                </td>
                <td className="tabular">{formatPlain(item.currentVersion)}</td>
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
