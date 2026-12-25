import { RecordTable as Table } from '../components/Workspace';
import { Status } from '../components/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Gap = {
  createdAt: string;
  id: string;
  status: string;
  modelAvailable: boolean;
  findings: Array<{ type: string; title?: string; code?: string }>;
  citations: Array<{ excerpt: string }>;
};

export function GapAnalysisPage() {
  const { status, t, locale, formatDateTime } = useI18n();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['gaps'], queryFn: () => api<Gap[]>('/ai/gap-analyses') });
  const run = useMutation({
    mutationFn: (question: string) =>
      api('/ai/gap-analyses', { method: 'POST', body: JSON.stringify({ question }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['gaps'] }),
  });
  const decide = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      api(`/ai/gap-analyses/${id}/${accept ? 'accept' : 'reject'}`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['gaps'] }),
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingGaps')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('gapAnalysis')} scope={t('gapAnalysisScope')} />
      <ErrorText error={run.error} />
      <ErrorText error={decide.error} />
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          run.mutate(String(new FormData(event.currentTarget).get('question')).trim());
        }}
      >
        <input
          type="search"
          dir="auto"
          className="field"
          name="question"
          aria-label={t('gapAnalysis')}
          placeholder={locale === 'fa' ? 'پرسش درباره شواهد (اختیاری)' : 'Ask about the evidence (optional)'}
        />
        <button className="btn-primary" disabled={run.isPending} type="submit">
          {t('runGapAnalysis')}
        </button>
      </form>
      {!list.data?.length && <p className="empty-register">{t('noRecords')}</p>}
      {(list.data ?? []).map((item) => (
        <section key={item.id} className="panel">
          <p>
            {item.createdAt && formatDateTime(item.createdAt)} · <Status value={item.status} /> ·{' '}
            {item.modelAvailable ? t('assistant') : t('insufficientEvidence')}
          </p>
          <Table headers={[t('kind'), t('title')]}>
            {item.findings.map((finding, index) => (
              <tr key={`${item.id}-${index}`}>
                <td>{status(finding.type.toUpperCase())}</td>
                <td>{[finding.code, finding.title].filter(Boolean).join(' · ')}</td>
              </tr>
            ))}
          </Table>
          {item.citations.map((citation, index) => (
            <p key={`${item.id}-c-${index}`}>{citation.excerpt}</p>
          ))}
          {item.status === 'DRAFT' ? (
            <>
              <button
                type="button"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ id: item.id, accept: true })}
              >
                {t('acceptSuggestion')}
              </button>
              <button
                type="button"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ id: item.id, accept: false })}
              >
                {t('rejectSuggestion')}
              </button>
            </>
          ) : null}
        </section>
      ))}
    </div>
  );
}
