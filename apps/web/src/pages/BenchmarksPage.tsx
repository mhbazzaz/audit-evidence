import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Run = { id: string; currentValue: number | null; priorValue: number | null; deltaPoints: number | null; suppressed: boolean; notes: string };

export function BenchmarksPage() {
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const list = useQuery({ queryKey: ['benchmarks'], queryFn: () => api<Run[]>('/benchmarks') });
  const compare = useMutation({
    mutationFn: () => api('/benchmarks', { method: 'POST', body: '{}' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['benchmarks'] }),
    onError: setError,
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingBenchmarks')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('benchmarks')} scope={t('benchmarksScope')} />
      <ErrorText error={error} />
      <button type="button" disabled={compare.isPending} onClick={() => compare.mutate()}>
        {locale === 'fa' ? 'مقایسه با آخرین گزارش ذخیره‌شده' : 'Compare with my latest snapshot'}
      </button>
      <Table headers={[t('currentPeriod'), t('priorPeriod'), t('percentagePoints'), t('status')]}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}><td>{item.currentValue ?? '—'}</td><td>{item.priorValue ?? '—'}</td><td>{item.deltaPoints ?? '—'}</td><td>{item.notes}</td></tr>
        ))}
      </Table>
    </div>
  );
}
