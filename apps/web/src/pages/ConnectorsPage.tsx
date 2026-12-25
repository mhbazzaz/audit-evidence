import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Connector = {
  id: string;
  name: string;
  adapterCode: string;
  enabled: boolean;
  fixtureMode: boolean;
  stale: boolean;
  lastError: string | null;
  lastSuccessAt: string | null;
};
type Catalog = { code: string; name: string; batch: string; evidence: string; liveVerification: string };
type Run = { id: string; status: string; pages: number; connector: { name: string }; startedAt: string };

export function ConnectorsPage() {
  const { status, t, locale, formatDateTime, formatPlain } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const catalog = useQuery({
    queryKey: ['connector-catalog'],
    queryFn: () => api<Catalog[]>('/connectors/catalog'),
  });
  const connectors = useQuery({
    queryKey: ['connectors', page],
    queryFn: () => api<Paged<Connector>>(listPath('/connectors', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const runs = useQuery({
    queryKey: ['collection-runs'],
    queryFn: () => api<Paged<Run>>('/collection-runs?pageSize=10'),
  });
  const create = useMutation({
    mutationFn: (body: {
      adapterCode: string;
      name: string;
      credentialRef: string;
      destinations: string[];
      fixtureMode: boolean;
    }) => api('/connectors', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['connectors'] }),
    onError: setError,
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      api(`/connectors/${id}/${action}`, {
        method: 'POST',
        body: action === 'runs' ? JSON.stringify({}) : undefined,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['connectors'] });
      void client.invalidateQueries({ queryKey: ['collection-runs'] });
    },
    onError: setError,
  });

  if (connectors.isLoading) return <LoadingBlock label={t('loadingConnectors')} />;
  if (connectors.error) return <ErrorText error={connectors.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('connectors')}
        scope={t('connectorsScope')}
        actions={
          <>
            {access.can('connector.manage') ? (
              <ActionDialog title={t('newConnector')} mutation={create}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    create.mutate({
                      adapterCode: String(form.get('adapterCode') ?? ''),
                      name: String(form.get('name') ?? ''),
                      credentialRef: String(form.get('credentialRef') ?? ''),
                      fixtureMode: String(form.get('destination')).startsWith('fixture://'),
                      destinations: [String(form.get('destination') ?? 'fixture://local')],
                    });
                  }}
                >
                  <FormField id="adapterCode" label={t('adapter')}>
                    <select id="adapterCode" className="field" name="adapterCode" required>
                      {(catalog.data ?? []).map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="connectorName" label={t('name')}>
                    <input id="connectorName" className="field" name="name" required />
                  </FormField>
                  <FormField id="credentialRef" label={t('credentialRef')}>
                    <input id="credentialRef" className="field" name="credentialRef" required />
                  </FormField>
                  <FormField id="destination" label={t('destination')}>
                    <input
                      id="destination"
                      className="field"
                      name="destination"
                      dir="ltr"
                      type="url"
                      pattern="(fixture|https)://.+"
                      defaultValue="fixture://local"
                      required
                    />
                  </FormField>
                  <small>{locale === 'fa' ? 'برای اتصال واقعی، نشانی HTTPS تأییدشده را وارد کنید. نشانی پیش‌فرض برای داده آزمایشی است.' : 'Use the approved HTTPS address for a live feed. The default uses test data.'}</small>
                  <button className="btn-primary" type="submit">
                    {t('saveConnector')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />

      <Views
        sections={[
          {
            title: t('connectors'),
            content: (
              <>
                {!connectors.data?.items.length ? (
                  <Empty title={t('noRecords')} />
                ) : (
                  <Table headers={[t('name'), t('adapter'), t('status'), t('stale'), '']}>
                    {connectors.data.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>
                          {item.adapterCode}{' '}
                          <small>{item.fixtureMode ? (locale === 'fa' ? 'آزمایشی' : 'Test data') : 'HTTPS'}</small>
                        </td>
                        <td>
                          <Status value={item.enabled ? 'ACTIVE' : 'DISABLED'} />
                        </td>
                        <td>{item.stale ? t('stale') : t('fresh')}</td>
                        <td>
                          {access.can('connector.manage') && !item.enabled ? (
                            <button type="button" onClick={() => act.mutate({ id: item.id, action: 'enable' })}>
                              {t('enable')}
                            </button>
                          ) : null}
                          {access.can('collection.run') && item.enabled ? (
                            <button type="button" onClick={() => act.mutate({ id: item.id, action: 'runs' })}>
                              {t('runCollection')}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
                <Pagination
                  page={connectors.data?.page ?? 1}
                  pageCount={connectors.data?.pageCount ?? 1}
                  total={connectors.data?.total ?? 0}
                  onPage={setPage}
                />
              </>
            ),
          },
          {
            title: t('collectionRuns'),
            content: (
              <>
                <Table headers={[t('name'), t('status'), t('pages'), t('start')]}>
                  {(runs.data?.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.connector.name}</td>
                      <td>
                        <Status value={item.status} />
                      </td>
                      <td className="tabular">{formatPlain(item.pages)}</td>
                      <td>{formatDateTime(item.startedAt)}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
          {
            title: t('adapter'),
            content: (
              <>
                <Table headers={[t('code'), t('name'), t('batch'), t('liveVerification')]}>
                  {(catalog.data ?? []).map((item) => (
                    <tr key={item.code}>
                      <td>{item.code}</td>
                      <td>{item.name}</td>
                      <td>{item.batch}</td>
                      <td>{status(item.liveVerification.toUpperCase())}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
