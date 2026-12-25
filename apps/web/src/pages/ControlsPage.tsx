import { CreateDialog } from '../components/CreateDialog';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import {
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

export function ControlsPage() {
  const { t, formatNumber } = useI18n();
  const access = useAccess();
  const canManage = access.can('control.manage');
  const client = useQueryClient();
  const [q, setQ] = useState('');
  const [standardId, setStandardId] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const standards = useQuery({
    queryKey: ['standards'],
    queryFn: () => api<{ items: Array<{ id: string; code: string; name: string }> }>('/standards?pageSize=100'),
  });
  const query = useQuery({
    queryKey: ['controls', q, standardId, page],
    queryFn: () =>
      api<
        Paged<{
          id: string;
          code: string;
          title: string;
          status: string;
          standard: { code: string };
          _count: { evidence: number };
        }>
      >(listPath('/controls', { page, pageSize: LIST_PAGE_SIZE, q, standardId })),
  });
  const create = useMutation({
    mutationFn: (body: { standardId: string; code: string; title: string; description?: string }) =>
      api('/controls', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['controls'] }),
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await create.mutateAsync({
        standardId: String(data.get('standardId')),
        code: String(data.get('controlCode')),
        title: String(data.get('controlTitle')),
        description: String(data.get('description') ?? ''),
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
        title={t('controls')}
        scope={t('controlsScope')}
        actions={
          canManage ? (
            <>
              <CreateDialog title={t('addControl')} busy={create.isPending} onOpen={() => setError(null)}>
                <form onSubmit={onSubmit} className="panel h-fit">
                  <FormField id="standardId" label={t('standard')}>
                    <select id="standardId" name="standardId" required className="field">
                      {standards.data?.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} {item.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="controlCode" label={t('controlCode')}>
                    <input id="controlCode" name="controlCode" required className="field" />
                  </FormField>
                  <FormField id="controlTitle" label={t('controlTitle')}>
                    <input id="controlTitle" name="controlTitle" required className="field" />
                  </FormField>
                  <FormField id="description" label={t('description')}>
                    <textarea id="description" name="description" className="field" />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('saveControl')}
                  </button>
                </form>
              </CreateDialog>
            </>
          ) : null
        }
      />
      <FilterBar>
        <FilterField label={t('filterControls')}>
          <input
            className="field"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder={t('codeOrTitle')}
            aria-label={t('filterControls')}
          />
        </FilterField>
        <FilterField label={t('standard')}>
          <select
            className="field"
            value={standardId}
            onChange={(event) => {
              setStandardId(event.target.value);
              setPage(1);
            }}
            aria-label={t('filterByStandard')}
          >
            <option value="">{t('allStandards')}</option>
            {standards.data?.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>
      {query.data ? (
        <div className="register-strip">
          <div>
            <span>{t('recordsOnFile')}</span>
            <strong>{formatNumber(query.data.total)}</strong>
          </div>
        </div>
      ) : null}
      {query.isLoading ? <LoadingBlock label={t('loadingControls')} /> : null}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? <Empty title={t('noControls')} /> : null}
      {query.data && query.data.items.length > 0 ? (
        <>
          <Table headers={[t('code'), t('title'), t('standard'), t('evidence'), t('status')]}>
            {query.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>
                  <Link to={`/controls/${item.id}`}>{item.code}</Link>
                </td>
                <td>{item.title}</td>
                <td className="tabular">{item.standard.code}</td>
                <td className="tabular">{formatNumber(item._count.evidence)}</td>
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
