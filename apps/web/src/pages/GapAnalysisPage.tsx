import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Gap = { id: string; status: string; modelAvailable: boolean; findings: Array<{ type: string; title?: string; code?: string }>; citations: Array<{ excerpt: string }> };

export function GapAnalysisPage() {
  const { t } = useI18n();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['gaps'], queryFn: () => api<Gap[]>('/ai/gap-analyses') });
  const run = useMutation({
    mutationFn: () => api('/ai/gap-analyses', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['gaps'] }),
  });
  const decide = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api(`/ai/gap-analyses/${id}/${accept ? 'accept' : 'reject'}`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['gaps'] }),
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingGaps')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('gapAnalysis')} scope={t('gapAnalysisScope')} />
      <ErrorText error={run.error} />
      <button type="button" onClick={() => run.mutate()}>{t('runGapAnalysis')}</button>
      {(list.data ?? []).map((item) => (
        <section key={item.id} className="panel">
          <p>{item.status} · {item.modelAvailable ? t('assistant') : t('insufficientEvidence')}</p>
          <Table headers={[t('kind'), t('title')]}>
            {item.findings.map((finding, index) => <tr key={`${item.id}-${index}`}><td>{finding.type}</td><td>{finding.code ?? finding.title}</td></tr>)}
          </Table>
          {item.citations.map((citation, index) => <p key={`${item.id}-c-${index}`}>{citation.excerpt}</p>)}
          {item.status === 'DRAFT' ? (
            <>
              <button type="button" onClick={() => decide.mutate({ id: item.id, accept: true })}>{t('acceptSuggestion')}</button>
              <button type="button" onClick={() => decide.mutate({ id: item.id, accept: false })}>{t('rejectSuggestion')}</button>
            </>
          ) : null}
        </section>
      ))}
    </div>
  );
}
