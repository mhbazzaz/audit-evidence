import { Summary, RecordTable as Table } from '../components/Workspace';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Run = {
  id: string;
  currentValue: number | null;
  priorValue: number | null;
  deltaPoints: number | null;
  suppressed: boolean;
  comparable: boolean;
  createdAt: string;
  notes: string;
};

export function BenchmarksPage() {
  const { t, locale, formatDateTime, formatNumber } = useI18n();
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
  const latest = list.data?.[0];
  const fa = locale === 'fa';
  const percent = (value: number | null) =>
    value === null
      ? '—'
      : new Intl.NumberFormat(fa ? 'fa-IR' : 'en', { style: 'percent', maximumFractionDigits: 2 }).format(
          value / 100,
        );
  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('benchmarks')} scope={t('benchmarksScope')} />
      <ErrorText error={error} />
      <button className="btn-primary" type="button" disabled={compare.isPending} onClick={() => compare.mutate()}>
        {locale === 'fa' ? 'مقایسه با آخرین گزارش ذخیره‌شده' : 'Compare with my latest snapshot'}
      </button>
      {latest && (
        <Summary
          items={[
            [t('currentPeriod'), percent(latest.currentValue)],
            [t('priorPeriod'), percent(latest.priorValue)],
            [t('percentagePoints'), latest.deltaPoints == null ? '—' : formatNumber(latest.deltaPoints)],
          ]}
        />
      )}
      <Table
        headers={[
          fa ? 'زمان مقایسه' : 'Compared',
          t('currentPeriod'),
          t('priorPeriod'),
          t('percentagePoints'),
          t('status'),
        ]}
      >
        {(list.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{formatDateTime(item.createdAt)}</td>
            <td>{percent(item.currentValue)}</td>
            <td>{percent(item.priorValue)}</td>
            <td className="tabular">{item.deltaPoints == null ? '—' : formatNumber(item.deltaPoints)}</td>
            <td>
              {item.suppressed
                ? fa
                  ? 'نمونه ناکافی'
                  : 'Sample too small'
                : !item.comparable
                  ? fa
                    ? 'ناسازگاری روش محاسبه'
                    : 'Different calculation methods'
                  : item.deltaPoints === null
                    ? fa
                      ? 'داده ناکافی'
                      : 'Missing observation'
                    : fa
                      ? 'قابل مقایسه'
                      : 'Comparable'}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
