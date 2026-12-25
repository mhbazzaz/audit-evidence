import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { type Analytics } from '../lib/analytics';
import { ActivityPulse, ColumnChart, GroupedBars, Metric } from '../components/charts';
import { Empty, ErrorText, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export function CompliancePage() {
  const { t, formatDate, formatNumber } = useI18n();
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Analytics>('/compliance/dashboard') });
  if (query.isLoading) return <LoadingBlock label={t('loadingGap')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const data = query.data!;
  return (
    <div className="register-workspace">
      <PageHeader title={t('complianceTitle')} scope={t('demoBankControls')} />
      <p className="formula">{t('readinessScope')}</p>
      <div className="metric-row">
        <Metric label={t('applicableControls')} value={formatNumber(data.applicable)} />
        <Metric label={t('coveredControls')} value={formatNumber(data.covered)} tone="ok" />
        <Metric label={t('missingEvidence')} value={formatNumber(data.missing)} tone="gold" />
        <Metric label={t('expiredEvidence')} value={formatNumber(data.expired)} tone="danger" />
      </div>
      <div className="chart-grid">
        <GroupedBars
          title={t('coverageByStandard')}
          scope={t('coverageScope')}
          rows={data.coverageByStandard.map((row) => ({
            label: `${row.code}, ${row.name}`,
            covered: row.covered,
            applicable: row.applicable,
          }))}
        />
        <ColumnChart title={t('evidenceByStatus')} scope={t('whereReview')} rows={data.evidenceByStatus} />
      </div>
      <ActivityPulse title={t('ledgerActivity')} scope={t('activity14')} points={data.activityByDay} />
      <h3 className="section-title">{t('missingApproved')}</h3>
      {data.missingControls.length === 0 ? (
        <Empty title={t('allCovered')} />
      ) : (
        <Table headers={[t('control'), t('title'), t('standard')]}>
          {data.missingControls.map((control) => (
            <tr key={control.id} className="border-b border-[var(--rule)]">
              <td>
                <Link to={`/controls/${control.id}`}>{control.code}</Link>
              </td>
              <td>{control.title}</td>
              <td>{control.standard}</td>
            </tr>
          ))}
        </Table>
      )}
      <h3 className="section-title mt-6">{t('expiredEvidence')}</h3>
      {data.expiredEvidence.length === 0 ? (
        <Empty title={t('noExpired')} />
      ) : (
        <Table headers={[t('evidence'), t('validUntil')]}>
          {data.expiredEvidence.map((item) => (
            <tr key={item.id} className="border-b border-[var(--rule)]">
              <td>
                <Link to={`/evidence/${item.id}`}>{item.title}</Link>
              </td>
              <td className="tabular">{item.validUntil ? formatDate(item.validUntil) : '—'}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
