import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { localDateInput } from '../lib/dates';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function EvidenceDetailPage() {
  const { t, formatDate, formatDateTime } = useI18n();
  const access = useAccess();
  const canUpdate = access.can('evidence.update');
  const canSubmit = access.can('evidence.submit');
  const canApprove = access.can('evidence.approve');
  const canReject = access.can('evidence.reject');
  const canAct = canUpdate || canSubmit || canApprove || canReject;
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['evidence', id],
    queryFn: () =>
      api<{
        id: string;
        title: string;
        description: string;
        status: string;
        validFrom: string | null;
        validUntil: string | null;
        owner: { displayName: string };
        reviewComment: string | null;
        controls: Array<{ control: { id: string; code: string; title: string } }>;
        documents: Array<{ document: { id: string; title: string } }>;
        history: Array<{ id: string; toStatus: string; comment: string | null; createdAt: string }>;
      }>(`/evidence/${id}`),
  });
  const controls = useQuery({
    queryKey: ['controls'],
    queryFn: () => api<{ items: Array<{ id: string; code: string; title: string }> }>('/controls?pageSize=100'),
    enabled: canUpdate,
  });
  const documents = useQuery({
    queryKey: ['documents'],
    queryFn: () => api<{ items: Array<{ id: string; title: string }> }>('/documents?pageSize=100'),
    enabled: canUpdate,
  });

  const refresh = () => client.invalidateQueries({ queryKey: ['evidence', id] });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      api(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: (body: { title?: string; description?: string; validFrom?: string; validUntil?: string }) =>
      api(`/evidence/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: refresh,
  });

  async function mapControl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const controlId = String(new FormData(event.currentTarget).get('controlId'));
    try {
      await act.mutateAsync({ path: `/evidence/${id}/controls`, body: { controlId } });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function attachDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const documentId = String(new FormData(event.currentTarget).get('documentId'));
    try {
      await act.mutateAsync({ path: `/evidence/${id}/documents`, body: { documentId } });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function saveDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await update.mutateAsync({
        validFrom: String(data.get('validFrom') || '') || undefined,
        validUntil: String(data.get('validUntil') || '') || undefined,
      });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function review(event: FormEvent<HTMLFormElement>, path: string) {
    event.preventDefault();
    const comment = String(new FormData(event.currentTarget).get('comment') ?? '');
    try {
      await act.mutateAsync({ path, body: { comment } });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingEvidence')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const item = query.data!;

  return (
    <div className={canAct ? 'work-grid' : undefined}>
      <div>
        <PageHeader title={item.title} scope={t('ownerName', { name: item.owner.displayName })} />
        <Status value={item.status} />
        <p className="mt-3">{item.description}</p>
        <p className="mt-2 text-[var(--muted)] tabular">
          {t('validRange', {
            from: item.validFrom ? formatDate(item.validFrom) : t('openDate'),
            to: item.validUntil ? formatDate(item.validUntil) : t('openDate'),
          })}
        </p>
        {item.reviewComment ? <p className="mt-2">{t('reviewComment', { comment: item.reviewComment })}</p> : null}
        <h3 className="section-title mt-6">{t('controls')}</h3>
        <ul className="record-list">
          {item.controls.map((row) => (
            <li key={row.control.id}>
              <Link to={`/controls/${row.control.id}`}>
                {row.control.code} {row.control.title}
              </Link>
            </li>
          ))}
        </ul>
        <h3 className="section-title mt-6">{t('documents')}</h3>
        <ul className="record-list">
          {item.documents.map((row) => (
            <li key={row.document.id}>
              <Link to={`/documents/${row.document.id}`}>{row.document.title}</Link>
            </li>
          ))}
        </ul>
        <h3 className="section-title mt-6">{t('history')}</h3>
        <ol className="record-list">
          {item.history.map((entry) => (
            <li key={entry.id}>
              <Status value={entry.toStatus} />
              {entry.comment ? ` ${entry.comment}` : ''}
              <span className="ms-2 text-[var(--muted)] tabular">{formatDateTime(entry.createdAt)}</span>
            </li>
          ))}
        </ol>
      </div>
      {canAct ? (
      <aside className="inspector-stack">
        {canUpdate ? (
        <>
        <form onSubmit={mapControl} className="panel">
          <FormField id="controlId" label={t('mapControl')}>
            <select id="controlId" name="controlId" className="field">
              {controls.data?.items.map((control) => (
                <option key={control.id} value={control.id}>
                  {control.code} {control.title}
                </option>
              ))}
            </select>
          </FormField>
          <button className="btn" type="submit">
            {t('mapControl')}
          </button>
        </form>
        <form onSubmit={attachDocument} className="panel">
          <FormField id="documentId" label={t('attachDocument')}>
            <select id="documentId" name="documentId" className="field">
              {documents.data?.items.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </select>
          </FormField>
          <button className="btn" type="submit">
            {t('attachDocument')}
          </button>
        </form>
        <form onSubmit={saveDates} className="panel">
          <h3>{t('validity')}</h3>
          <FormField id="validFrom" label={t('validFrom')}>
            <DateInput id="validFrom" name="validFrom" defaultValue={localDateInput(item.validFrom)} />
          </FormField>
          <FormField id="validUntil" label={t('validUntil')}>
            <DateInput id="validUntil" name="validUntil" defaultValue={localDateInput(item.validUntil)} />
          </FormField>
          <button className="btn" type="submit">{t('saveValidity')}</button>
        </form>
        </>
        ) : null}
        <div className="panel review-stack">
          {canSubmit ? (
          <button className="btn-primary" type="button" onClick={() => act.mutate({ path: `/evidence/${id}/submit` })}>
            {t('submitEvidence')}
          </button>
          ) : null}
          {canApprove ? (
          <form className="form-stack" onSubmit={(event) => review(event, `/evidence/${id}/approve`)}>
            <FormField id="approveComment" label={t('approvalComment')}>
              <input id="approveComment" name="comment" defaultValue={t('approvedDefault')} className="field" />
            </FormField>
            <button className="btn-ok" type="submit">
              {t('approveEvidence')}
            </button>
          </form>
          ) : null}
          {canReject ? (
          <form className="form-stack" onSubmit={(event) => review(event, `/evidence/${id}/reject`)}>
            <FormField id="rejectComment" label={t('rejectionComment')}>
              <input id="rejectComment" name="comment" required className="field" />
            </FormField>
            <button className="btn-danger" type="submit">
              {t('rejectEvidence')}
            </button>
          </form>
          ) : null}
          <ErrorText error={error || act.error || update.error} />
        </div>
      </aside>
      ) : null}
    </div>
  );
}
