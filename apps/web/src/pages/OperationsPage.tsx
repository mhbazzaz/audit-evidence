import { RecordTable, Summary } from '../components/Workspace';
import { RefreshCw } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export function OperationsPage() {
  const { t, locale, formatDate } = useI18n();
  const metrics = useQuery({
    queryKey: ['ops-metrics'],
    queryFn: () =>
      api<{ outboxBacklog: number; failedCollectionRuns: number; activeHolds: number }>('/ops/metrics'),
  });
  const license = useQuery({
    queryKey: ['ops-license'],
    queryFn: async () => (await api<{ status: string; validUntil: string } | null | undefined>('/ops/license')) ?? null,
  });
  const ready = useQuery({
    queryKey: ['ready'],
    queryFn: () => api<{ status: string; dependencies: Record<string, boolean> }>('/ready'),
  });
  if (metrics.isLoading) return <LoadingBlock label={t('loadingOperations')} />;
  if (metrics.error) return <ErrorText error={metrics.error} />;
  const fa = locale === 'fa';
  const services: Record<string, string> = {
    database: fa ? 'پایگاه داده' : 'Database',
    storage: fa ? 'ذخیره‌سازی' : 'File storage',
    elasticsearch: 'Elasticsearch',
    ollama: 'Ollama',
    workflow: t('workflows'),
  };
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('operations')}
        scope={t('operationsScope')}
        actions={
          <button
            type="button"
            className="btn"
            disabled={metrics.isFetching || ready.isFetching || license.isFetching}
            onClick={() => void Promise.all([metrics.refetch(), ready.refetch(), license.refetch()])}
          >
            <RefreshCw size={16} />
            {fa ? 'به‌روزرسانی' : 'Refresh'}
          </button>
        }
      />
      <Summary
        items={[
          [fa ? 'رویدادهای در صف' : 'Queued events', metrics.data?.outboxBacklog],
          [fa ? 'گردآوری ناموفق' : 'Failed collections', metrics.data?.failedCollectionRuns],
          [fa ? 'نگهداری‌های قانونی فعال' : 'Active legal holds', metrics.data?.activeHolds],
        ]}
      />
      <h3 className="section-title">{fa ? 'وضعیت سرویس‌ها' : 'Service health'}</h3>
      <ErrorText error={ready.error} />
      {ready.data && (
        <RecordTable headers={[fa ? 'سرویس' : 'Service', t('status')]}>
          {Object.entries(ready.data.dependencies).map(([name, ok]) => (
            <tr key={name}>
              <td>{services[name] ?? name}</td>
              <td>
                <span className={'status-chip ' + (ok ? 'ok' : 'danger')}>
                  {ok ? (fa ? 'در دسترس' : 'Available') : fa ? 'خارج از دسترس' : 'Unavailable'}
                </span>
              </td>
            </tr>
          ))}
        </RecordTable>
      )}
      <h3 className="section-title">{fa ? 'مجوز نرم‌افزار' : 'License'}</h3>
      <ErrorText error={license.error} />
      {license.isSuccess && (
        <p className="panel">
          {license.data ? license.data.status + ' · ' + formatDate(license.data.validUntil) : (fa ? 'مجوزی ثبت نشده است.' : 'No license installed.')}
        </p>
      )}
    </div>
  );
}
