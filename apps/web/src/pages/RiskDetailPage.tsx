import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type RiskDetail = {
  id: string;
  code: string;
  title: string;
  status: string;
  assessments: Array<{ id: string; kind: string; likelihood: number; impact: number; score: number; justification: string }>;
  treatments: Array<{ id: string; strategy: string; plan: string }>;
  acceptances: Array<{ id: string; residualScore: number; rationale: string; expiresAt: string; escalatedAt: string | null }>;
};

export function RiskDetailPage() {
  const { t, formatDateTime } = useI18n();
  const access = useAccess();
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({ queryKey: ['risk', id], queryFn: () => api<RiskDetail>(`/risks/${id}`) });
  const refresh = () => client.invalidateQueries({ queryKey: ['risk', id] });
  const treat = useMutation({
    mutationFn: (body: { strategy: string; plan: string }) => api(`/risks/${id}/treatments`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
    onError: setError,
  });
  const accept = useMutation({
    mutationFn: (body: { rationale: string; expiresAt: string; appetite: number; compensating?: string }) =>
      api(`/risks/${id}/acceptances`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
    onError: setError,
  });

  if (query.isLoading) return <LoadingBlock label={t('loadingRisk')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const risk = query.data!;
  return (
    <div>
      <PageHeader title={`${risk.code} · ${risk.title}`} scope={t('riskDetail')} />
      <p>{risk.status}</p>
      <ErrorText error={error} />
      <Table headers={[t('kind'), t('inherent'), t('status')]}>
        {risk.assessments.map((item) => (
          <tr key={item.id}><td>{item.kind}</td><td>{item.likelihood}×{item.impact}={item.score}</td><td>{item.justification}</td></tr>
        ))}
      </Table>
      <Table headers={[t('kind'), t('treatmentPlan')]}>
        {risk.treatments.map((item) => <tr key={item.id}><td>{item.strategy}</td><td>{item.plan}</td></tr>)}
      </Table>
      <Table headers={[t('residual'), t('acceptanceRationale'), t('expiresAt')]}>
        {risk.acceptances.map((item) => (
          <tr key={item.id}><td>{item.residualScore}</td><td>{item.rationale}</td><td>{formatDateTime(item.expiresAt)}{item.escalatedAt ? ` · ${t('status')}` : ''}</td></tr>
        ))}
      </Table>
      {access.can('risk.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          treat.mutate({ strategy: 'MITIGATE', plan: String(form.get('plan') ?? '') });
        }}>
          <FormField id="treatPlan" label={t('treatmentPlan')}><input id="treatPlan" className="field" name="plan" required /></FormField>
          <button type="submit">{t('treatRisk')}</button>
        </form>
      ) : null}
      {access.can('risk.accept') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          accept.mutate({
            rationale: String(form.get('rationale') ?? ''),
            expiresAt: String(form.get('expiresAt') ?? ''),
            appetite: 12,
            compensating: String(form.get('compensating') ?? '') || undefined,
          });
        }}>
          <FormField id="acceptRationale" label={t('acceptanceRationale')}><input id="acceptRationale" className="field" name="rationale" required /></FormField>
          <FormField id="acceptExpiry" label={t('expiresAt')}><input id="acceptExpiry" className="field" name="expiresAt" type="datetime-local" required /></FormField>
          <FormField id="compensating" label={t('treatmentPlan')}><input id="compensating" className="field" name="compensating" /></FormField>
          <button type="submit">{t('acceptRisk')}</button>
        </form>
      ) : null}
    </div>
  );
}
