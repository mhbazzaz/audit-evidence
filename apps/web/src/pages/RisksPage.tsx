import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Risk = {
  id: string;
  code: string;
  title: string;
  status: string;
  assessments: Array<{ kind: string; score: number; likelihood: number; impact: number }>;
};

export function RisksPage() {
  const { t } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [cell, setCell] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const risks = useQuery({
    queryKey: ['risks', page],
    queryFn: () => api<Paged<Risk>>(listPath('/risks', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const heatmap = useQuery({
    queryKey: ['risk-heatmap', cell],
    queryFn: () => api<{ cells: Record<string, number>; total: number; drilldown: Array<{ id: string; code: string; title: string; score: number }> }>(`/risks/heatmap${cell ? `?cell=${cell}` : ''}`),
  });
  const kris = useQuery({ queryKey: ['kris'], queryFn: () => api<Array<{ id: string; code: string; name: string; threshold: number; observations: Array<{ value: number }> }>>('/kris') });
  const create = useMutation({
    mutationFn: (body: { code: string; title: string }) => api<{ id: string }>('/risks', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['risks'] }),
    onError: setError,
  });
  const assess = useMutation({
    mutationFn: ({ id, kind, likelihood, impact }: { id: string; kind: 'INHERENT' | 'RESIDUAL'; likelihood: number; impact: number }) =>
      api(`/risks/${id}/assessments`, { method: 'POST', body: JSON.stringify({ kind, likelihood, impact, justification: `${kind} assessment` }) }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['risks'] });
      void client.invalidateQueries({ queryKey: ['risk-heatmap'] });
    },
    onError: setError,
  });
  const createKri = useMutation({
    mutationFn: (body: { code: string; name: string; unit: string; threshold: number }) => api('/kris', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['kris'] }),
    onError: setError,
  });

  if (risks.isLoading) return <LoadingBlock label={t('loadingRisks')} />;
  if (risks.error) return <ErrorText error={risks.error} />;
  return (
    <div>
      <PageHeader title={t('risks')} scope={t('risksScope')} />
      <ErrorText error={error} />
      <p>{t('heatmap')}: {Object.entries(heatmap.data?.cells ?? {}).map(([key, value]) => (
        <button key={key} type="button" className="btn" onClick={() => setCell(key)}>{key}={value}</button>
      )) || '—'}</p>
      {cell ? (
        <Table headers={[t('code'), t('title'), t('residual')]}>
          {(heatmap.data?.drilldown ?? []).map((item) => (
            <tr key={item.id}><td><Link to={`/risks/${item.id}`}>{item.code}</Link></td><td>{item.title}</td><td>{item.score}</td></tr>
          ))}
        </Table>
      ) : null}
      {access.can('risk.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          create.mutate({ code: String(form.get('code') ?? ''), title: String(form.get('title') ?? '') });
        }}>
          <FormField id="riskCode" label={t('code')}><input id="riskCode" className="field" name="code" required /></FormField>
          <FormField id="riskTitle" label={t('title')}><input id="riskTitle" className="field" name="title" required /></FormField>
          <button type="submit">{t('saveRisk')}</button>
        </form>
      ) : null}
      {!risks.data?.items.length ? <Empty title={t('noRecords')} /> : (
        <Table headers={[t('code'), t('title'), t('status'), t('inherent'), t('residual'), '']}>
          {risks.data.items.map((item) => {
            const inherent = item.assessments.find((row) => row.kind === 'INHERENT');
            const residual = item.assessments.find((row) => row.kind === 'RESIDUAL');
            return (
              <tr key={item.id}>
                <td><Link to={`/risks/${item.id}`}>{item.code}</Link></td>
                <td>{item.title}</td>
                <td>{item.status}</td>
                <td>{inherent ? `${inherent.likelihood}×${inherent.impact}=${inherent.score}` : '—'}</td>
                <td>{residual ? `${residual.likelihood}×${residual.impact}=${residual.score}` : '—'}</td>
                <td>
                  {access.can('risk.manage') ? (
                    <>
                      <button type="button" onClick={() => assess.mutate({ id: item.id, kind: 'INHERENT', likelihood: 4, impact: 5 })}>{t('scoreInherent')}</button>
                      <button type="button" onClick={() => assess.mutate({ id: item.id, kind: 'RESIDUAL', likelihood: 2, impact: 5 })}>{t('scoreResidual')}</button>
                    </>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <Pagination page={risks.data?.page ?? 1} pageCount={risks.data?.pageCount ?? 1} total={risks.data?.total ?? 0} onPage={setPage} />
      <h3 className="section-title">{t('kris')}</h3>
      {access.can('risk.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          createKri.mutate({ code: String(form.get('code') ?? ''), name: String(form.get('name') ?? ''), unit: 'count', threshold: Number(form.get('threshold')) });
        }}>
          <FormField id="kriCode" label={t('code')}><input id="kriCode" className="field" name="code" required /></FormField>
          <FormField id="kriName" label={t('name')}><input id="kriName" className="field" name="name" required /></FormField>
          <FormField id="kriThreshold" label={t('threshold')}><input id="kriThreshold" className="field" name="threshold" type="number" required /></FormField>
          <button type="submit">{t('saveKri')}</button>
        </form>
      ) : null}
      <Table headers={[t('code'), t('name'), t('threshold'), t('status')]}>
        {(kris.data ?? []).map((item) => (
          <tr key={item.id}><td>{item.code}</td><td>{item.name}</td><td>{item.threshold}</td><td>{item.observations[0]?.value ?? '—'}</td></tr>
        ))}
      </Table>
    </div>
  );
}
