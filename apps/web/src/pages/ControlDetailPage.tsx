import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { HorizontalBars } from '../components/charts';
import { ErrorText, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function ControlDetailPage() {
  const { t } = useI18n();
  const access = useAccess();
  const canAsk = access.can('ai.use');
  const { id } = useParams();
  const query = useQuery({
    queryKey: ['control', id],
    queryFn: () =>
      api<{
        id: string;
        code: string;
        title: string;
        description: string;
        standard: { name: string };
        requirements: Array<{ requirement: { id: string; code: string; title: string } }>;
        evidence: Array<{ evidence: { id: string; title: string; status: string } }>;
      }>(`/controls/${id}`),
  });
  const analyze = useMutation({
    mutationFn: () => api<{ analysis: { answer: string; citations: Array<{ documentTitle: string }> } }>(`/ai/controls/${id}/analyze`, { method: 'POST' }),
  });

  if (query.isLoading) return <LoadingBlock label={t('loadingControl')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const control = query.data!;
  const approved = control.evidence.filter((item) => item.evidence.status === 'APPROVED').length;
  return (
    <div className={canAsk ? 'work-grid record-workspace' : 'register-workspace'}>
      <div>
        <PageHeader title={`${control.code} ${control.title}`} scope={control.standard.name} />
        <p>{control.description}</p>
        <div className="mt-4">
          <HorizontalBars
            title={t('mappedEvidence')}
            scope={t('mappedEvidenceScope')}
            rows={[{ label: t('approvedEvidence'), value: approved, max: Math.max(control.evidence.length, 1) }]}
          />
        </div>
        <h3 className="section-title mt-6">{t('requirements')}</h3>
        <ul className="record-list">
          {control.requirements.map((item) => (
            <li key={item.requirement.id}>
              {item.requirement.code} {item.requirement.title}
            </li>
          ))}
        </ul>
        <h3 className="section-title mt-6">{t('mappedEvidence')}</h3>
        <ul className="record-list">
          {control.evidence.map((item) => (
            <li key={item.evidence.id} className="flex justify-between gap-3">
              <Link to={`/evidence/${item.evidence.id}`}>{item.evidence.title}</Link>
              <Status value={item.evidence.status} />
            </li>
          ))}
        </ul>
      </div>
      {canAsk ? (
      <aside className="panel h-fit review-stack">
        <h3>{t('controlAssistant')}</h3>
        <p className="text-[var(--muted)]">{t('advisoryOnly')}</p>
        <button className="btn-primary" type="button" onClick={() => analyze.mutate()}>
          {t('analyzeControl')}
        </button>
        <ErrorText error={analyze.error} />
        {analyze.data ? <p className="mt-3 whitespace-pre-wrap">{analyze.data.analysis.answer}</p> : null}
      </aside>
      ) : null}
    </div>
  );
}
