import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { todayIso } from '../lib/dates';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

const REMEDIATION_STATUSES = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'];

export function FindingDetailPage() {
  const { t, status } = useI18n();
  const access = useAccess();
  const canUpdate = access.can('audit.update');
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['finding', id],
    queryFn: () =>
      api<{
        description: string;
        recommendation: string;
        severity: string;
        status: string;
        remediations: Array<{ id: string; action: string; status: string }>;
      }>(`/findings/${id}`),
  });
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ id: string }>('/auth/me') });
  const evidence = useQuery({
    queryKey: ['evidence'],
    queryFn: () => api<{ items: Array<{ id: string; title: string }> }>('/evidence?pageSize=100'),
    enabled: canUpdate,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['finding', id] });
  const create = useMutation({
    mutationFn: (body: { action: string; ownerId: string; dueDate: string }) =>
      api(`/findings/${id}/remediations`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ remediationId, status: nextStatus, evidenceId }: { remediationId: string; status?: string; evidenceId?: string }) =>
      api(`/remediations/${remediationId}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus, evidenceId }) }),
    onSuccess: refresh,
  });
  const close = useMutation({
    mutationFn: (evidenceId: string) => api(`/findings/${id}/close`, { method: 'POST', body: JSON.stringify({ evidenceId }) }),
    onSuccess: refresh,
    onError: setError,
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await create.mutateAsync({
        action: String(data.get('action')),
        ownerId: me.data!.id,
        dueDate: String(data.get('dueDate')),
      });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingFinding')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const finding = query.data!;
  return (
    <div>
      <PageHeader title={t('finding')} scope={status(finding.severity)} />
      <Status value={finding.status} />
      <p className="mt-3">{finding.description}</p>
      <p className="mt-2 text-[var(--muted)]">{finding.recommendation}</p>
      <h3 className="section-title">{t('remediation')}</h3>
      <ul className="record-list">
        {finding.remediations.map((item) => (
          <li key={item.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{item.action}</span>
              <Status value={item.status} />
            </div>
            {canUpdate ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <select
                className="field field-inline"
                value={item.status}
                aria-label={t('remediationStatusFor', { action: item.action })}
                onChange={(event) => update.mutate({ remediationId: item.id, status: event.target.value })}
              >
                {REMEDIATION_STATUSES.map((itemStatus) => (
                  <option key={itemStatus} value={itemStatus}>
                    {status(itemStatus)}
                  </option>
                ))}
              </select>
              <select
                className="field field-inline"
                defaultValue=""
                aria-label={t('attachEvidenceTo', { action: item.action })}
                onChange={(event) => {
                  if (event.target.value) update.mutate({ remediationId: item.id, evidenceId: event.target.value });
                }}
              >
                <option value="">{t('attachEvidence')}</option>
                {evidence.data?.items.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title}
                  </option>
                ))}
              </select>
            </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canUpdate && finding.status !== 'CLOSED' ? (
        <form className="panel mt-4 max-w-xl" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          close.mutate(String(data.get('evidenceId') ?? ''));
        }}>
          <FormField id="closeEvidence" label={t('validationEvidence')}>
            <select id="closeEvidence" name="evidenceId" className="field" required>
              <option value="">{t('attachEvidence')}</option>
              {evidence.data?.items.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
            </select>
          </FormField>
          <button className="btn-primary" type="submit">{t('closeFinding')}</button>
        </form>
      ) : null}
      {canUpdate ? (
      <form onSubmit={onSubmit} className="panel mt-4 max-w-xl">
        <FormField id="action" label={t('action')}>
          <textarea id="action" name="action" required className="field" />
        </FormField>
        <FormField id="dueDate" label={t('dueDate')}>
          <DateInput id="dueDate" name="dueDate" required defaultValue={todayIso()} />
        </FormField>
        <ErrorText error={error || update.error} />
        <button className="btn-primary" type="submit">{t('saveRemediation')}</button>
      </form>
      ) : null}
    </div>
  );
}
