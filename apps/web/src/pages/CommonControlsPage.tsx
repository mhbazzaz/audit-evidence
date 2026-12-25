import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type CommonControl = {
  id: string;
  code: string;
  title: string;
  status: string;
  _count: { mappings: number; evidence: number };
};

export function CommonControlsPage() {
  const { t, formatNumber } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['common-controls', page],
    queryFn: () => api<Paged<CommonControl>>(listPath('/common-controls', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const create = useMutation({
    mutationFn: (body: { code: string; title: string }) =>
      api('/common-controls', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['common-controls'] }),
    onError: setError,
  });

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({ code: String(data.get('code') ?? ''), title: String(data.get('title') ?? '') });
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingCommonControls')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const data = query.data!;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('commonControls')}
        scope={t('commonControlsScope')}
        actions={
          <>
            {access.can('control.manage') ? (
              <ActionDialog title={t('newCommonControl')} mutation={create}>
                <form className="task-form" onSubmit={onCreate}>
                  <FormField id="commonCode" label={t('code')}>
                    <input id="commonCode" className="field" name="code" required />
                  </FormField>
                  <FormField id="commonTitle" label={t('title')}>
                    <input id="commonTitle" className="field" name="title" required />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('saveCommonControl')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />

      {!data.items.length ? (
        <Empty title={t('noRecords')} />
      ) : (
        <Table headers={[t('code'), t('title'), t('status'), t('mappings'), t('evidence')]}>
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link to={`/common-controls/${item.id}`}>{item.code}</Link>
              </td>
              <td>{item.title}</td>
              <td>
                <Status value={item.status} />
              </td>
              <td className="tabular">{formatNumber(item._count.mappings)}</td>
              <td className="tabular">{formatNumber(item._count.evidence)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination page={data.page} pageCount={data.pageCount} total={data.total} onPage={setPage} />
    </div>
  );
}
