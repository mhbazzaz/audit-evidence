import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';
import { todayIso } from '../lib/dates';

export function RequestDetailPage() {
  const { t, formatDateTime } = useI18n();
  const { id } = useParams();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['request', id],
    queryFn: () =>
      api<{
        evidenceNeeded: string;
        status: string;
        overdue: boolean;
        dueDate: string;
        originalDueDate: string;
        owner: { displayName: string };
        responses: Array<{ id: string; revision: number; notes: string; status: string; documents: Array<{ evidence: { title: string } }> }>;
        timeline: Array<{ id: string; type: string; detail: string; createdAt: string }>;
        comments: Array<{ id: string; body: string; visibility: string }>;
      }>(`/audit-requests/${id}`),
  });
  const evidence = useQuery({
    queryKey: ['evidence-options'],
    queryFn: () => api<{ items: Array<{ id: string; title: string }> }>('/evidence?pageSize=100'),
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['request', id] });
  const respond = useMutation({
    mutationFn: (body: { notes: string; evidenceIds: string[] }) =>
      api(`/audit-requests/${id}/responses`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
    onError: setError,
  });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      api(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    onSuccess: refresh,
    onError: setError,
  });

  async function onRespond(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await respond.mutateAsync({
      notes: String(data.get('notes')),
      evidenceIds: [String(data.get('evidenceId'))].filter(Boolean),
    });
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingRequest')} />;
  if (query.error || !query.data) return <ErrorText error={query.error} />;
  const item = query.data;
  return (
    <div>
      <PageHeader title={item.evidenceNeeded} scope={item.owner.displayName} />
      <p><Status value={item.status} /> {item.overdue ? <Status value="OVERDUE" /> : null}</p>
      <p>{t('dueDate')}: {item.dueDate.slice(0, 10)} · {t('originalDue')}: {item.originalDueDate.slice(0, 10)}</p>
      <ErrorText error={error} />
      <h3 className="section-title">{t('responses')}</h3>
      <ol className="record-list">
        {item.responses.map((response) => (
          <li key={response.id}>
            #{response.revision} {response.status}: {response.notes}
            {response.documents.map((row) => ` · ${row.evidence.title}`).join('')}
          </li>
        ))}
      </ol>
      <form className="stack-form" onSubmit={onRespond}>
        <FormField id="responseNotes" label={t('responseNotes')}>
          <textarea id="responseNotes" name="notes" className="field" required />
        </FormField>
        <FormField id="responseEvidence" label={t('evidence')}>
          <select id="responseEvidence" name="evidenceId" className="field">
            {evidence.data?.items.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
          </select>
        </FormField>
        <button className="btn-primary" type="submit">{t('saveResponse')}</button>
        <button className="btn" type="button" onClick={() => act.mutate({ path: `/audit-requests/${id}/submit` })}>{t('submitResponse')}</button>
      </form>
      {access.can('audit.update') ? (
        <div className="inline-form mt-4">
          <button className="btn-ok" type="button" onClick={() => act.mutate({ path: `/audit-requests/${id}/accept`, body: { note: 'Accepted' } })}>{t('acceptResponse')}</button>
          <button className="btn-danger" type="button" onClick={() => act.mutate({ path: `/audit-requests/${id}/return`, body: { reason: 'Incomplete response' } })}>{t('returnResponse')}</button>
        </div>
      ) : null}
      <form
        className="stack-form mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void act.mutateAsync({
            path: `/audit-requests/${id}/extensions`,
            body: { reason: String(data.get('reason')), proposedDue: String(data.get('proposedDue')) },
          });
        }}
      >
        <FormField id="extensionReason" label={t('extensionReason')}><input id="extensionReason" name="reason" className="field" required /></FormField>
        <FormField id="proposedDue" label={t('dueDate')}><DateInput id="proposedDue" name="proposedDue" defaultValue={todayIso(7)} /></FormField>
        <button className="btn" type="submit">{t('requestExtension')}</button>
      </form>
      <h3 className="section-title mt-6">{t('timeline')}</h3>
      <ol className="record-list">
        {item.timeline.map((event) => (
          <li key={event.id}>{event.type}: {event.detail} <span className="tabular">{formatDateTime(event.createdAt)}</span></li>
        ))}
      </ol>
    </div>
  );
}
