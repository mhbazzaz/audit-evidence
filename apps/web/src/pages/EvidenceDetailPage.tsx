import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api, downloadFile } from '../lib/api';
import { localDateInput } from '../lib/dates';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type SubmissionDocument = {
  documentId: string;
  documentVersionId: string;
  documentTitle: string;
  version: number;
  fileName: string;
  checksum: string;
};

type Submission = {
  id: string;
  revision: number;
  integrity: 'PINNED' | 'UNVERIFIED';
  submittedAt: string;
  submittedBy: { id?: string; displayName: string };
  reviewDecision: string | null;
  reviewComment: string | null;
  reconciliationNote: string | null;
  documents: SubmissionDocument[];
  controls: Array<{ controlCode: string; controlTitle: string; standardCode: string; standardVersion: string }>;
};

type EvidenceDetail = {
  id: string;
  title: string;
  description: string;
  status: string;
  validFrom: string | null;
  validUntil: string | null;
  owner: { id: string; displayName: string };
  reviewComment: string | null;
  controls: Array<{ control: { id: string; code: string; title: string } }>;
  documents: Array<{ document: { id: string; title: string } }>;
  history: Array<{ id: string; toStatus: string; comment: string | null; createdAt: string }>;
  currentSubmission: Submission | null;
  latestDocuments: Array<{
    documentId: string;
    title: string;
    latestVersion: number | null;
    reviewedVersion: number | null;
    differsFromReviewed: boolean;
  }>;
  versionDifference: boolean;
  reviewIntegrity: 'PINNED' | 'UNVERIFIED' | null;
};

export function EvidenceDetailPage() {
  const { t, formatDate, formatDateTime, formatPlain } = useI18n();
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
    queryFn: () => api<EvidenceDetail>(`/evidence/${id}`),
  });
  const selfReview = Boolean(
    query.data &&
    access.me.data &&
    (query.data.owner.id === access.me.data.id ||
      query.data.currentSubmission?.submittedBy.id === access.me.data.id),
  );
  const submissions = useQuery({
    queryKey: ['evidence', id, 'submissions'],
    queryFn: () => api<{ items: Submission[] }>(`/evidence/${id}/submissions`),
    enabled: Boolean(id),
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

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['evidence', id] });
  };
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

  async function reconcile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('note') ?? '');
    try {
      await act.mutateAsync({ path: `/evidence/${id}/reconcile`, body: { note } });
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingEvidence')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const item = query.data!;
  const submission = item.currentSubmission;
  const editable = item.status === 'DRAFT' || item.status === 'REJECTED';
  const showReview =
    (canSubmit && item.status === 'DRAFT') ||
    (selfReview && item.status === 'UNDER_REVIEW') ||
    (canApprove && !selfReview && item.status === 'UNDER_REVIEW') ||
    (canReject && !selfReview && item.status === 'UNDER_REVIEW') ||
    (canApprove && item.reviewIntegrity === 'UNVERIFIED');
  const showInspector = canAct && ((canUpdate && editable) || showReview);

  return (
    <div className={showInspector ? 'work-grid record-workspace' : 'record-workspace'}>
      <div className="record-object">
        <PageHeader title={item.title} scope={t('ownerName', { name: item.owner.displayName })} />
        <div className="record-meta">
          <Status value={item.status} />
          <span className="tabular">
            {t('validRange', {
              from: item.validFrom ? formatDate(item.validFrom) : t('openDate'),
              to: item.validUntil ? formatDate(item.validUntil) : t('openDate'),
            })}
          </span>
        </div>
        <p className="mt-3">{item.description}</p>
        {item.reviewComment ? <p className="mt-2">{t('reviewComment', { comment: item.reviewComment })}</p> : null}

        {submission ? (
          <>
            <h3 className="section-title mt-6">{t('reviewedVersions')}</h3>
            {item.reviewIntegrity === 'UNVERIFIED' ? (
              <p className="integrity-banner">{t('unverifiedSubmission')}</p>
            ) : (
              <p className="version-match">{t('pinnedSubmission')}</p>
            )}
            {submission.reconciliationNote ? <p className="mt-2">{t('reconciledNote')}</p> : null}
            <ul className="record-list">
              {submission.documents.map((document) => (
                <li key={document.documentVersionId} className="review-file">
                  <Link to={`/documents/${document.documentId}`}>{document.documentTitle}</Link>
                  <span>
                    {t('reviewedVersion', { version: formatPlain(document.version) })} · {document.fileName}
                  </span>
                  <span className="measured">{t('checksumLabel', { checksum: document.checksum })}</span>
                  <div className="review-file-actions">
                    <Status value={submission.integrity} />
                    <button
                      className="btn"
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `/evidence/${item.id}/submissions/${submission.id}/documents/${document.documentVersionId}/download`,
                          document.fileName,
                        ).catch((err) => setError(err))
                      }
                    >
                      {t('downloadReviewed')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button
              className="btn mt-3"
              type="button"
              onClick={() =>
                api(`/evidence/${item.id}/export`)
                  .then((payload) => {
                    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `evidence-${item.id}-revision-${submission.revision}.json`;
                    link.click();
                    URL.revokeObjectURL(url);
                  })
                  .catch((err) => setError(err))
              }
            >
              {t('exportReview')}
            </button>
          </>
        ) : (
          <p className="mt-6 text-[var(--muted)]">{t('noSubmission')}</p>
        )}

        <h3 className="section-title mt-6">{t('latestVersions')}</h3>
        {item.versionDifference ? (
          <p className="version-diff">{t('versionChanged')}</p>
        ) : (
          <p className="version-match">{t('versionsMatch')}</p>
        )}
        <ul className="record-list">
          {item.latestDocuments.map((document) => (
            <li key={document.documentId}>
              <Link to={`/documents/${document.documentId}`}>{document.title}</Link>
              <span className="ms-2 text-[var(--muted)]">
                {document.latestVersion ? t('latestVersion', { version: formatPlain(document.latestVersion) }) : t('openDate')}
              </span>
            </li>
          ))}
        </ul>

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
        <AssessmentPanel evidenceId={id!} />
        <h3 className="section-title mt-6">{t('submissionHistory')}</h3>
        {submissions.isLoading ? <LoadingBlock label={t('loadingEvidence')} /> : null}
        <ErrorText error={submissions.error} />
        <ol className="record-list">
          {(submissions.data?.items ?? []).map((entry) => (
            <li key={entry.id}>
              <Status value={entry.integrity} />
              {` #${formatPlain(entry.revision)} ${entry.submittedBy.displayName} `}
              <span className="text-[var(--muted)] tabular">{formatDateTime(entry.submittedAt)}</span>
              {entry.reviewDecision ? (
                <>
                  {' '}
                  <Status value={entry.reviewDecision} />
                </>
              ) : null}
            </li>
          ))}
        </ol>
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
      {showInspector ? (
        <aside className="inspector-stack">
          {canUpdate && editable ? (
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
                  <DateInput id="validFrom" name="validFrom" optional={!item.validFrom} defaultValue={localDateInput(item.validFrom)} />
                </FormField>
                <FormField id="validUntil" label={t('validUntil')}>
                  <DateInput id="validUntil" name="validUntil" optional={!item.validUntil} defaultValue={localDateInput(item.validUntil)} />
                </FormField>
                <button className="btn" type="submit">
                  {t('saveValidity')}
                </button>
              </form>
            </>
          ) : null}
          {showReview ? (
          <div className="panel review-stack">
            {canSubmit && item.status === 'DRAFT' ? (
              <button
                className="btn-primary"
                type="button"
                onClick={() => act.mutate({ path: `/evidence/${id}/submit` })}
              >
                {t('submitEvidence')}
              </button>
            ) : null}
            {selfReview && item.status === 'UNDER_REVIEW' ? <p>{t('ownSubmissionBlocked')}</p> : null}
            {canApprove && !selfReview && item.status === 'UNDER_REVIEW' ? (
              <form className="form-stack" onSubmit={(event) => review(event, `/evidence/${id}/approve`)}>
                <FormField id="approveComment" label={t('approvalComment')}>
                  <input
                    id="approveComment"
                    name="comment"
                    defaultValue={t('approvedDefault')}
                    className="field"
                  />
                </FormField>
                <button className="btn-ok" type="submit">
                  {t('approveEvidence')}
                </button>
              </form>
            ) : null}
            {canReject && !selfReview && item.status === 'UNDER_REVIEW' ? (
              <form className="form-stack" onSubmit={(event) => review(event, `/evidence/${id}/reject`)}>
                <FormField id="rejectComment" label={t('rejectionComment')}>
                  <input id="rejectComment" name="comment" required className="field" />
                </FormField>
                <button className="btn-danger" type="submit">
                  {t('rejectEvidence')}
                </button>
              </form>
            ) : null}
            {canApprove && item.reviewIntegrity === 'UNVERIFIED' ? (
              <form className="form-stack" onSubmit={reconcile}>
                <FormField id="reconcileNote" label={t('reconciliationNote')}>
                  <input id="reconcileNote" name="note" required className="field" />
                </FormField>
                <button className="btn" type="submit">
                  {t('reconcileSubmission')}
                </button>
              </form>
            ) : null}
            <ErrorText error={error || act.error || update.error} />
          </div>
          ) : (
            <ErrorText error={error || act.error || update.error} />
          )}
        </aside>
      ) : null}
    </div>
  );
}

function AssessmentPanel({ evidenceId }: { evidenceId: string }) {
  const { t, locale, formatDateTime, formatNumber } = useI18n();
  const client = useQueryClient();
  const history = useQuery({
    queryKey: ['assessments', evidenceId],
    queryFn: () =>
      api<
        Array<{
          id: string;
          weightedMean: number | null;
          scores: Record<string, { score: number | null; reason: string }>;
          complete: boolean;
          createdAt: string;
        }>
      >(`/evidence/${evidenceId}/assessments`),
  });
  const assess = useMutation({
    mutationFn: () => api(`/evidence/${evidenceId}/assessments`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['assessments', evidenceId] }),
  });
  const latest = history.data?.[0];
  const labels: Record<string, string> =
    locale === 'fa'
      ? {
          relevance: 'مرتبط بودن',
          completeness: 'کامل بودن',
          freshness: 'به‌روز بودن',
          authenticity: 'اصالت',
          coverage: 'پوشش',
        }
      : {
          relevance: 'Relevance',
          completeness: 'Completeness',
          freshness: 'Freshness',
          authenticity: 'Authenticity',
          coverage: 'Coverage',
        };
  return (
    <section className="quality-panel">
      <header>
        <h3>{t('qualityScore')}</h3>
        <button className="btn" type="button" onClick={() => assess.mutate()} disabled={assess.isPending}>
          {t('assessEvidence')}
        </button>
      </header>
      <ErrorText error={history.error || assess.error} />
      {latest ? (
        <>
          <strong className="measured">{latest.complete && latest.weightedMean != null ? formatNumber(Number(latest.weightedMean.toFixed(1))) : t('incompleteAssessment')}</strong>
          <small>{formatDateTime(latest.createdAt)}</small>
          {Object.entries(latest.scores ?? {}).map(([key, item]) => (
            <details key={key}>
              <summary>
                <span>{labels[key] ?? key}</span>
                <meter aria-label={labels[key] ?? key} min={0} max={100} value={item.score ?? 0} />
                <b className="measured">{item.score == null ? '—' : formatNumber(item.score)}</b>
              </summary>
              <p dir="auto">{item.reason}</p>
            </details>
          ))}
        </>
      ) : (
        history.isSuccess && <p>{t('noRecords')}</p>
      )}
    </section>
  );
}
