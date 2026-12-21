import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Run = { id: string; currentValue: number | null; priorValue: number | null; deltaPoints: number | null; suppressed: boolean; notes: string };

export function BenchmarksPage() {
  const { t } = useI18n();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const list = useQuery({ queryKey: ['benchmarks'], queryFn: () => api<Run[]>('/benchmarks') });
  const compare = useMutation({
    mutationFn: (body: { current: number; prior: number; sampleSize: number }) => api('/benchmarks', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['benchmarks'] }),
    onError: setError,
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingBenchmarks')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('benchmarks')} scope={t('benchmarksScope')} />
      <ErrorText error={error} />
      <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        compare.mutate({ current: Number(form.get('current')), prior: Number(form.get('prior')), sampleSize: Number(form.get('sampleSize')) });
      }}>
        <FormField id="current" label={t('currentPeriod')}><input id="current" className="field" name="current" type="number" required /></FormField>
        <FormField id="prior" label={t('priorPeriod')}><input id="prior" className="field" name="prior" type="number" required /></FormField>
        <FormField id="sampleSize" label={t('sampleSize')}><input id="sampleSize" className="field" name="sampleSize" type="number" required /></FormField>
        <button type="submit">{t('inspect')}</button>
      </form>
      <Table headers={[t('currentPeriod'), t('priorPeriod'), t('percentagePoints'), t('status')]}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}><td>{item.currentValue ?? '—'}</td><td>{item.priorValue ?? '—'}</td><td>{item.deltaPoints ?? '—'}</td><td>{item.notes}</td></tr>
        ))}
      </Table>
    </div>
  );
}
