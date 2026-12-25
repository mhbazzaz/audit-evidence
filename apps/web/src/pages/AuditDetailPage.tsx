import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { todayIso } from '../lib/dates';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

const AUDIT_STATUSES = ['PLANNED', 'IN_PROGRESS', 'FIELDWORK', 'REPORTING', 'CLOSED'];
const REQUEST_STATUSES = ['OPEN', 'IN_PROGRESS', 'SUBMITTED', 'ACCEPTED', 'REJECTED', 'OVERDUE'];

export function AuditDetailPage() {
  const { t, status, formatNumber } = useI18n();
  const access = useAccess();
  const canUpdate = access.can('audit.update');
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['audit', id],
    queryFn: () =>
      api<{
        name: string;
        scope: string;
        status: string;
        owner: { displayName: string };
        requests: Array<{
          id: string;
          evidenceNeeded: string;
          status: string;
          control: { code: string };
          comments: Array<{ id: string; body: string }>;
        }>;
        findings: Array<{ id: string; description: string; severity: string; status: string }>;
        controls: Array<{ control: { id: string; code: string } }>;
      }>(`/audits/${id}`),
  });
  const controls = useQuery({
    queryKey: ['controls'],
    queryFn: () => api<{ items: Array<{ id: string; code: string }> }>('/controls?pageSize=100'),
    enabled: canUpdate,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['audit', id] });
  const createRequest = useMutation({
    mutationFn: (body: { controlId: string; evidenceNeeded: string; ownerId: string; dueDate: string }) =>
      api(`/audits/${id}/requests`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
  });
  const createFinding = useMutation({
    mutationFn: (body: Record<string, string>) => api(`/audits/${id}/findings`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
  });
  const updateAudit = useMutation({
    mutationFn: (statusValue: string) => api(`/audits/${id}`, { method: 'PATCH', body: JSON.stringify({ status: statusValue }) }),
    onSuccess: refresh,
  });
  const updateRequest = useMutation({
    mutationFn: ({ requestId, status: requestStatus }: { requestId: string; status: string }) =>
      api(`/audit-requests/${requestId}`, { method: 'PATCH', body: JSON.stringify({ status: requestStatus }) }),
    onSuccess: refresh,
  });
  const commentRequest = useMutation({
    mutationFn: ({ requestId, body }: { requestId: string; body: string }) =>
      api(`/audit-requests/${requestId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: refresh,
  });

  async function onRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await createRequest.mutateAsync({
        controlId: String(data.get('controlId')),
        evidenceNeeded: String(data.get('evidenceNeeded')),
        ownerId: access.me.data!.id,
        dueDate: String(data.get('dueDate')),
      });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function onFinding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await createFinding.mutateAsync({
        severity: String(data.get('severity')),
        description: String(data.get('description')),
        recommendation: String(data.get('recommendation')),
        ownerId: access.me.data!.id,
        dueDate: String(data.get('dueDate')),
      });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function onComment(event: FormEvent<HTMLFormElement>, requestId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get('body'));
    try {
      await commentRequest.mutateAsync({ requestId, body });
      form.reset();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingAudit')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const audit = query.data!;
  return (
    <div className="register-workspace">
      <PageHeader title={audit.name} scope={audit.scope} />
      <div className="record-meta">
        <Status value={audit.status} />
        <span>{t('ownerLine', { name: audit.owner.displayName })}</span>
      </div>
      <div className="audit-identity">
        <div>
          <span>{t('requests')}</span>
          <strong>{formatNumber(audit.requests.length)}</strong>
        </div>
        <div>
          <span>{t('findings')}</span>
          <strong>{formatNumber(audit.findings.length)}</strong>
        </div>
        <div>
          <span>{t('controls')}</span>
          <strong>{formatNumber(audit.controls.length)}</strong>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {canUpdate ? (
          <>
        <label className="text-[var(--muted)]" htmlFor="auditStatus">
          {t('updateStatus')}
        </label>
        <select
          id="auditStatus"
          className="field field-inline"
          value={audit.status}
          onChange={(event) => updateAudit.mutate(event.target.value)}
        >
          {AUDIT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {status(item)}
            </option>
          ))}
        </select>
          </>
        ) : null}
      </div>
      <h3 className="section-title mt-6">{t('requests')}</h3>
      <ul className="record-list">
        {audit.requests.map((request) => (
          <li key={request.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {request.control.code}: {request.evidenceNeeded}
              </span>
              <span className="flex items-center gap-2">
                <Status value={request.status} />
                {canUpdate ? (
                <select
                  className="field field-inline"
                  value={request.status}
                  aria-label={t('statusFor', { name: request.evidenceNeeded })}
                  onChange={(event) => updateRequest.mutate({ requestId: request.id, status: event.target.value })}
                >
                  {REQUEST_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {status(item)}
                    </option>
                  ))}
                </select>
                ) : null}
              </span>
            </div>
            {request.comments?.length ? (
              <ul className="mt-2 text-[var(--muted)]">
                {request.comments.map((comment) => (
                  <li key={comment.id}>{comment.body}</li>
                ))}
              </ul>
            ) : null}
            {canUpdate ? (
            <form className="inline-form mt-2" onSubmit={(event) => onComment(event, request.id)}>
              <input name="body" required className="field" placeholder={t('addRequestComment')} />
              <button className="btn" type="submit">
                {t('saveComment')}
              </button>
            </form>
            ) : null}
          </li>
        ))}
      </ul>
      <h3 className="section-title mt-6">{t('findings')}</h3>
      <ul className="record-list">
        {audit.findings.map((finding) => (
          <li key={finding.id}>
            <Link to={`/findings/${finding.id}`}>{finding.description}</Link> {status(finding.severity)} <Status value={finding.status} />
          </li>
        ))}
      </ul>
      {canUpdate ? (
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <form onSubmit={onRequest} className="panel">
          <h3>{t('createRequest')}</h3>
          <FormField id="requestControlId" label={t('control')}>
            <select id="requestControlId" name="controlId" className="field">
              {(audit.controls.length ? audit.controls.map((row) => row.control) : controls.data?.items ?? []).map((control) => (
                <option key={control.id} value={control.id}>
                  {control.code}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="evidenceNeeded" label={t('evidenceNeeded')}>
            <textarea id="evidenceNeeded" name="evidenceNeeded" required className="field" />
          </FormField>
          <FormField id="requestDueDate" label={t('dueDate')}>
            <DateInput id="requestDueDate" name="dueDate" required defaultValue={todayIso()} />
          </FormField>
          <button className="btn-primary" type="submit">{t('saveRequest')}</button>
        </form>
        <form onSubmit={onFinding} className="panel">
          <h3>{t('createFinding')}</h3>
          <FormField id="severity" label={t('severity')}>
            <select id="severity" name="severity" className="field">
              <option value="LOW">{status('LOW')}</option>
              <option value="MEDIUM">{status('MEDIUM')}</option>
              <option value="HIGH">{status('HIGH')}</option>
              <option value="CRITICAL">{status('CRITICAL')}</option>
            </select>
          </FormField>
          <FormField id="findingDescription" label={t('description')}>
            <textarea id="findingDescription" name="description" required className="field" />
          </FormField>
          <FormField id="recommendation" label={t('recommendation')}>
            <textarea id="recommendation" name="recommendation" required className="field" />
          </FormField>
          <FormField id="findingDueDate" label={t('dueDate')}>
            <DateInput id="findingDueDate" name="dueDate" required defaultValue={todayIso()} />
          </FormField>
          <button className="btn-primary" type="submit">{t('saveFinding')}</button>
        </form>
      </div>
      ) : null}
      <ErrorText error={error || updateAudit.error || updateRequest.error} />
    </div>
  );
}
