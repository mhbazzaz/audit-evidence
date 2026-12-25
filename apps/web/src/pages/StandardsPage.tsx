import { CreateDialog } from '../components/CreateDialog';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

type StandardRow = {
  id: string;
  code: string;
  name: string;
  version: string;
  status: string;
  _count: { controls: number };
};

export function StandardsPage() {
  const { t, formatNumber, formatPlain } = useI18n();
  const access = useAccess();
  const canManage = access.can('control.manage');
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['standards', q, page],
    queryFn: () => api<Paged<StandardRow>>(listPath('/standards', { page, pageSize: LIST_PAGE_SIZE, q })),
  });
  const catalog = useQuery({
    queryKey: ['standards', 'catalog'],
    queryFn: () => api<Paged<StandardRow>>('/standards?pageSize=100'),
    enabled: canManage,
  });
  const create = useMutation({
    mutationFn: (body: { code: string; name: string; version: string }) =>
      api('/standards', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['standards'] }),
  });
  const addRequirement = useMutation({
    mutationFn: (body: { standardId: string; code: string; title: string }) =>
      api(`/standards/${body.standardId}/requirements`, {
        method: 'POST',
        body: JSON.stringify({ code: body.code, title: body.title }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['standards'] }),
  });
  const items = query.data?.items ?? [];
  const catalogItems = catalog.data?.items ?? [];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await create.mutateAsync({
        code: String(data.get('code')),
        name: String(data.get('name')),
        version: String(data.get('version')),
      });
      form.reset();
      form.closest('dialog')?.close();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function onRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await addRequirement.mutateAsync({
        standardId: String(data.get('standardId')),
        code: String(data.get('requirementCode')),
        title: String(data.get('requirementTitle')),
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
        title={t('standards')}
        scope={t('standardsScope')}
        actions={
          canManage ? (
            <>
              <CreateDialog title={t('addStandard')} busy={create.isPending} onOpen={() => setError(null)}>
                <form onSubmit={onSubmit} className="panel h-fit">
                  <FormField id="code" label={t('code')}>
                    <input id="code" name="code" required className="field" />
                  </FormField>
                  <FormField id="name" label={t('name')}>
                    <input id="name" name="name" required className="field" />
                  </FormField>
                  <FormField id="version" label={t('version')}>
                    <input id="version" name="version" required className="field" />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('saveStandard')}
                  </button>
                </form>
              </CreateDialog>
              <CreateDialog
                title={t('addRequirement')}
                busy={addRequirement.isPending}
                onOpen={() => setError(null)}
              >
                <form onSubmit={onRequirement} className="panel h-fit">
                  <FormField id="standardId" label={t('standard')}>
                    <select id="standardId" name="standardId" required className="field">
                      {catalogItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} {item.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="requirementCode" label={t('requirementId')}>
                    <input id="requirementCode" name="requirementCode" required className="field" />
                  </FormField>
                  <FormField id="requirementTitle" label={t('requirementHeading')}>
                    <input id="requirementTitle" name="requirementTitle" required className="field" />
                  </FormField>
                  <ErrorText error={error} />
                  <button className="btn-primary" type="submit">
                    {t('saveRequirement')}
                  </button>
                </form>
              </CreateDialog>
            </>
          ) : null
        }
      />
      <FilterBar>
        <FilterField label={t('filterStandards')}>
          <input
            className="field"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder={t('codeOrName')}
            aria-label={t('filterStandards')}
          />
        </FilterField>
      </FilterBar>
      {query.isLoading ? <LoadingBlock label={t('loadingStandards')} /> : null}
      <ErrorText error={query.error} />
      {items.length === 0 && !query.isLoading ? (
        <Empty title={t('noStandards')} action={canManage ? t('addStandardHint') : undefined} />
      ) : null}
      {items.length > 0 ? (
        <>
          <Table headers={[t('code'), t('name'), t('version'), t('controls'), t('status')]}>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td>{item.code}</td>
                <td>{item.name}</td>
                <td className="tabular">{/^\d+$/.test(item.version) ? formatPlain(Number(item.version)) : item.version}</td>
                <td className="tabular">{formatNumber(item._count.controls)}</td>
                <td>
                  <Status value={item.status} />
                </td>
              </tr>
            ))}
          </Table>
          <Pagination
            page={query.data!.page}
            pageCount={query.data!.pageCount}
            total={query.data!.total}
            onPage={setPage}
          />
        </>
      ) : null}
    </div>
  );
}
