import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function IntegrityPage() {
  const { status, t, locale, formatDateTime } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [verify, setVerify] = useState<string>('');
  const ledger = useQuery({
    queryKey: ['custody'],
    queryFn: () =>
      api<Array<{ id: string; action: string; resourceType: string; createdAt: string }>>('/integrity/ledger'),
  });
  const holds = useQuery({
    queryKey: ['holds'],
    queryFn: () =>
      api<Array<{ id: string; resourceId: string; reason: string; releasedAt: string | null }>>(
        '/integrity/holds',
      ),
  });
  const evidence = useQuery({
    queryKey: ['evidence-options'],
    queryFn: () => api<{ items: Array<{ id: string; title: string }> }>('/evidence?pageSize=100'),
    enabled: access.can('integrity.manage'),
  });
  const capabilities = useQuery({
    queryKey: ['storage-caps'],
    queryFn: () => api<{ provider: string; worm: boolean }>('/integrity/capabilities'),
  });
  const exportEvidence = useMutation({
    mutationFn: (evidenceId: string) =>
      api<{ id: string; status: string }>('/integrity/exports', {
        method: 'POST',
        body: JSON.stringify({ evidenceId }),
      }),
    onSuccess: async (data) => {
      const result = await api<{ state: string }>(`/integrity/exports/${data.id}/verify`);
      setVerify(status(result.state.toUpperCase()));
      void client.invalidateQueries({ queryKey: ['custody'] });
    },
    onError: setError,
  });
  const hold = useMutation({
    mutationFn: (body: { resourceType: string; resourceId: string; reason: string }) =>
      api('/integrity/holds', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['holds'] }),
    onError: setError,
  });

  if (ledger.isLoading) return <LoadingBlock label={t('loadingIntegrity')} />;
  if (ledger.error) return <ErrorText error={ledger.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('integrity')}
        scope={t('integrityScope')}
        actions={
          <>
            {access.can('integrity.manage') ? (
              <ActionDialog title={t('exportPackage')} mutation={exportEvidence}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    exportEvidence.mutate(String(form.get('evidenceId') ?? ''));
                  }}
                >
                  <FormField id="exportEvidence" label={t('evidence')}>
                    <select id="exportEvidence" className="field" name="evidenceId" required>
                      {(evidence.data?.items ?? []).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('exportPackage')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
            {access.can('integrity.manage') ? (
              <ActionDialog title={t('placeHold')} mutation={hold} secondary>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    hold.mutate({
                      resourceType: 'evidence',
                      resourceId: String(form.get('resourceId') ?? ''),
                      reason: String(form.get('reason') ?? ''),
                    });
                  }}
                >
                  <FormField id="holdResource" label={t('evidence')}>
                    <select id="holdResource" className="field" name="resourceId" required>
                      {(evidence.data?.items ?? []).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="holdReason" label={t('holdReason')}>
                    <input id="holdReason" className="field" name="reason" required />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('placeHold')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />
      <ErrorText error={capabilities.error || holds.error || evidence.error} />
      <p className="formula">
        {capabilities.data
          ? `${capabilities.data.provider} · WORM ${capabilities.data.worm ? t('yes') : t('no')}`
          : ''}
      </p>
      {verify ? <p className="formula">{verify}</p> : null}

      <Views
        sections={[
          {
            title: t('custody'),
            content: (
              <>
                <Table
                  headers={[
                    t('kind'),
                    locale === 'fa' ? 'مورد' : 'Resource',
                    locale === 'fa' ? 'زمان ثبت' : 'Recorded',
                  ]}
                >
                  {(ledger.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{status(item.action.toUpperCase())}</td>
                      <td>{item.resourceType}</td>
                      <td>{formatDateTime(item.createdAt)}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
          {
            title: locale === 'fa' ? 'نگهداری قانونی' : 'Legal holds',
            content: (
              <>
                <Table headers={[t('holdReason'), t('status')]}>
                  {(holds.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.reason}</td>
                      <td>{item.releasedAt ? t('COMPLETED') : t('OPEN')}</td>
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
