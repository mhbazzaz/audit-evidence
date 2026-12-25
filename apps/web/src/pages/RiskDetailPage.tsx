import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { Status } from '../components/ui';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { DateTimeInput, ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type RiskDetail = {
  id: string;
  code: string;
  title: string;
  status: string;
  assessments: Array<{
    id: string;
    kind: string;
    likelihood: number;
    impact: number;
    score: number;
    justification: string;
  }>;
  treatments: Array<{ id: string; strategy: string; plan: string }>;
  acceptances: Array<{
    id: string;
    residualScore: number;
    rationale: string;
    expiresAt: string;
    escalatedAt: string | null;
  }>;
};

export function RiskDetailPage() {
  const { status, t, locale, formatDateTime, formatNumber } = useI18n();
  const access = useAccess();
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({ queryKey: ['risk', id], queryFn: () => api<RiskDetail>(`/risks/${id}`) });
  const refresh = () => client.invalidateQueries({ queryKey: ['risk', id] });
  const treat = useMutation({
    mutationFn: (body: { strategy: string; plan: string }) =>
      api(`/risks/${id}/treatments`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
    onError: setError,
  });
  const accept = useMutation({
    mutationFn: (body: { rationale: string; expiresAt: string; compensating?: string }) =>
      api(`/risks/${id}/acceptances`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: refresh,
    onError: setError,
  });

  if (query.isLoading) return <LoadingBlock label={t('loadingRisk')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const risk = query.data!;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={`${risk.code} · ${risk.title}`}
        scope={t('riskDetail')}
        actions={
          <>
            {access.can('risk.manage') ? (
              <ActionDialog title={t('treatRisk')} mutation={treat}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    treat.mutate({ strategy: String(form.get('strategy')), plan: String(form.get('plan') ?? '') });
                  }}
                >
                  <FormField id="strategy" label={t('kind')}>
                    <select id="strategy" className="field" name="strategy">
                      {['MITIGATE', 'TRANSFER', 'AVOID', 'ACCEPT'].map((value) => (
                        <option value={value} key={value}>
                          {status(value)}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="treatPlan" label={t('treatmentPlan')}>
                    <input id="treatPlan" className="field" name="plan" required />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('treatRisk')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
            {access.can('risk.accept') ? (
              <ActionDialog title={t('acceptRisk')} mutation={accept} secondary>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    accept.mutate({
                      rationale: String(form.get('rationale') ?? ''),
                      expiresAt: new Date(String(form.get('expiresAt'))).toISOString(),

                      compensating: String(form.get('compensating') ?? '') || undefined,
                    });
                  }}
                >
                  <FormField id="acceptRationale" label={t('acceptanceRationale')}>
                    <input id="acceptRationale" className="field" name="rationale" required />
                  </FormField>
                  <FormField id="acceptExpiry" label={t('expiresAt')}>
                    <DateTimeInput id="acceptExpiry" name="expiresAt" required />
                  </FormField>
                  <FormField id="compensating" label={t('treatmentPlan')}>
                    <input id="compensating" className="field" name="compensating" />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('acceptRisk')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <p>
        <Status value={risk.status} />
      </p>
      <ErrorText error={error} />
      <h3 className="section-title">{t('riskDetail')}</h3>
      <Table headers={[t('kind'), locale === 'fa' ? 'امتیاز' : 'Score', t('rationale')]}>
        {risk.assessments.map((item) => (
          <tr key={item.id}>
            <td>{status(item.kind.toUpperCase())}</td>
            <td className="tabular" dir="ltr">
              {formatNumber(item.likelihood)}×{formatNumber(item.impact)}={formatNumber(item.score)}
            </td>
            <td>{item.justification}</td>
          </tr>
        ))}
      </Table>
      <h3 className="section-title">{t('treatmentPlan')}</h3>
      <Table headers={[t('kind'), t('treatmentPlan')]}>
        {risk.treatments.map((item) => (
          <tr key={item.id}>
            <td>{status(item.strategy.toUpperCase())}</td>
            <td>{item.plan}</td>
          </tr>
        ))}
      </Table>
      <h3 className="section-title">{t('acceptRisk')}</h3>
      <Table headers={[t('residual'), t('acceptanceRationale'), t('expiresAt')]}>
        {risk.acceptances.map((item) => (
          <tr key={item.id}>
            <td className="tabular">{formatNumber(item.residualScore)}</td>
            <td>{item.rationale}</td>
            <td>
              {formatDateTime(item.expiresAt)}
              {item.escalatedAt ? ` · ${t('status')}` : ''}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
