import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export function OperationsPage() {
  const { t } = useI18n();
  const metrics = useQuery({ queryKey: ['ops-metrics'], queryFn: () => api<{ outboxBacklog: number; failedCollectionRuns: number; activeHolds: number }>('/ops/metrics') });
  const license = useQuery({ queryKey: ['ops-license'], queryFn: () => api<{ status: string; validUntil: string } | null>('/ops/license') });
  const ready = useQuery({ queryKey: ['ready'], queryFn: () => api<{ status: string; dependencies: Record<string, boolean> }>('/ready') });
  if (metrics.isLoading) return <LoadingBlock label={t('loadingOperations')} />;
  if (metrics.error) return <ErrorText error={metrics.error} />;
  return (
    <div>
      <PageHeader title={t('operations')} scope={t('operationsScope')} />
      <p>{t('status')}: {ready.data?.status}</p>
      <p>Outbox {metrics.data?.outboxBacklog} · {t('FAIL')} {metrics.data?.failedCollectionRuns} · {t('placeHold')} {metrics.data?.activeHolds}</p>
      <p>{license.data ? `${license.data.status} · ${license.data.validUntil}` : t('noRecords')}</p>
    </div>
  );
}
