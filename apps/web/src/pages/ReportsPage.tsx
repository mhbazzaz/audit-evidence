import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, downloadFile } from '../lib/api';
import { type Analytics } from '../lib/analytics';
import {
  ActivityPulse,
  ColumnChart,
  GroupedBars,
  HorizontalBars,
  LollipopChart,
  Metric,
  StackedStatus,
} from '../components/charts';
import { todayIso } from '../lib/dates';
import {
  DateInput,
  Empty,
  ErrorText,
  FilterBar,
  FilterField,
  LoadingBlock,
  PageHeader,
  Table,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

function daysUntil(value: string | null) {
  if (!value) return 0;
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}

export function ReportsPage() {
  const [persona, setPersona] = useState('audit-manager');
  const { t, formatDate, formatNumber, locale } = useI18n();
  const [from, setFrom] = useState(() => todayIso(-13));
  const [to, setTo] = useState(() => todayIso());
  const [format, setFormat] = useState('pdf');
  const download = useMutation({
    mutationFn: async () => {
      const snapshot = await api<{ id: string }>('/reports/snapshots', {
        method: 'POST',
        body: JSON.stringify({ persona, from, to }),
      });
      return downloadFile(
        '/reports/snapshots/' + snapshot.id + '/export' + (format === 'csv' ? '' : '.' + format),
        'readiness-report.' + format,
      );
    },
  });
  const query = useQuery({
    queryKey: ['report', from, to],
    queryFn: () =>
      api<Analytics>(
        `/reports/analytics${from || to ? `?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}` : ''}`,
      ),
  });
  if (query.isLoading) return <LoadingBlock label={t('loadingReport')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const report = query.data!;
  const readiness = report.readinessPercent === null ? t('nA') : `${formatNumber(report.readinessPercent)}%`;
  return (
    <div className="register-workspace">
      <PageHeader
        title={t('reportTitle')}
        scope={t('reportScope')}
        actions={
          <>
            <select
              className="field no-print"
              disabled={format === 'csv'}
              aria-label={locale === 'fa' ? 'مخاطب گزارش' : 'Report audience'}
              value={persona}
              onChange={(event) => setPersona(event.target.value)}
            >
              <option value="audit-manager">{locale === 'fa' ? 'مدیر ممیزی' : 'Audit manager'}</option>
              <option value="ceo">CEO</option>
              <option value="ciso">CISO</option>
            </select>
            <button className="btn no-print" type="button" onClick={() => window.print()}>
              {t('printReport')}
            </button>
            <select
              className="field no-print"
              aria-label={locale === 'fa' ? 'نوع فایل' : 'File format'}
              value={format}
              onChange={(event) => setFormat(event.target.value)}
            >
              {['pdf', 'docx', 'csv'].map((ext) => (
                <option value={ext} key={ext}>
                  {ext.toUpperCase()}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-primary no-print"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              {locale === 'fa' ? 'دریافت گزارش' : 'Download report'}
            </button>
          </>
        }
      />
      <ErrorText error={download.error} />
      <FilterBar>
        <FilterField label={t('activityFrom')}>
          <DateInput value={from} onChange={(event) => setFrom(event.target.value)} optional />
        </FilterField>
        <FilterField label={t('activityTo')}>
          <DateInput value={to} onChange={(event) => setTo(event.target.value)} optional />
        </FilterField>
        <button
          className="btn"
          type="button"
          onClick={() => {
            setFrom(todayIso(-13));
            setTo(todayIso());
          }}
        >
          {t('clearDates')}
        </button>
      </FilterBar>
      <p className="report-lead">
        {t('reportLead', {
          covered: formatNumber(report.covered),
          applicable: formatNumber(report.applicable),
          readiness,
        })}
      </p>
      <p className="formula">{t('readinessScope')}</p>
      <div className="metric-row">
        <Metric
          label={t('covered')}
          value={`${formatNumber(report.covered)} / ${formatNumber(report.applicable)}`}
          tone="ok"
        />
        <Metric label={t('readiness')} value={readiness} tone="action" progress={report.readinessPercent} />
        <Metric label={t('pendingReviews')} value={report.pendingReviews} tone="gold" />
        <Metric label={t('openFindings')} value={report.openFindings} tone="gold" />
      </div>
      <h3 className="report-section">{t('coverage')}</h3>
      <div className="chart-grid">
        <GroupedBars
          title={t('coverageByStandard')}
          scope={t('coverageScope')}
          rows={report.coverageByStandard.map((row) => ({
            label: `${row.code}, ${row.name}`,
            covered: row.covered,
            applicable: row.applicable,
          }))}
        />
        <ColumnChart
          title={t('gapByStandard')}
          scope={t('gapScope')}
          tone="var(--gold)"
          rows={report.coverageByStandard.map((row) => ({
            key: row.code,
            label: row.code,
            count: Math.max(0, row.applicable - row.covered),
          }))}
        />
      </div>
      <h3 className="report-section">{t('reviewAndFindings')}</h3>
      <div className="chart-grid">
        <ColumnChart title={t('evidenceByStatus')} scope={t('lifecycle')} rows={report.evidenceByStatus} />
        <StackedStatus
          title={t('findingsByStatus')}
          scope={t('findingsRemediation')}
          rows={report.findingsByStatus ?? []}
        />
      </div>
      <div className="chart-grid">
        <LollipopChart title={t('findingsBySeverity')} scope={t('allFindings')} rows={report.findingsBySeverity} />
        <ColumnChart title={t('auditsByStatus')} scope={t('engagements')} rows={report.auditsByStatus} />
      </div>
      <h3 className="report-section">{t('ledgerWork')}</h3>
      <div className="chart-grid">
        <StackedStatus
          title={t('documentsByStatus')}
          scope={t('processingState')}
          rows={report.documentsByStatus}
        />
        <ColumnChart
          title={t('remediationByStatus')}
          scope={t('actionsOnFindings')}
          rows={report.remediationsByStatus}
        />
      </div>
      <h3 className="report-section">{t('activity')}</h3>
      <div className="chart-grid">
        <ActivityPulse title={t('activitySelected')} scope={t('recordedEvents')} points={report.activityByDay} />
        {report.expiringSoon.length === 0 ? (
          <section className="chart-card">
            <h3>{t('expiring30')}</h3>
            <p className="scope">{t('daysRemaining')}</p>
            <p className="text-[var(--muted)]">{t('noneExpiring')}</p>
          </section>
        ) : (
          <HorizontalBars
            title={t('expiring30')}
            scope={t('daysRemaining')}
            tone="var(--gold)"
            rows={report.expiringSoon.map((item) => ({
              label: item.title,
              value: daysUntil(item.validUntil),
              max: 30,
            }))}
          />
        )}
      </div>
      <h3 className="section-title">{t('gapList')}</h3>
      {report.missingControls.length === 0 ? (
        <Empty title={t('noGap')} />
      ) : (
        <Table headers={[t('control'), t('title'), t('standard')]}>
          {report.missingControls.map((control) => (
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
      {report.expiredEvidence.length === 0 ? (
        <Empty title={t('noExpired')} />
      ) : (
        <Table headers={[t('evidence'), t('validUntil')]}>
          {report.expiredEvidence.map((item) => (
            <tr key={item.id} className="border-b border-[var(--rule)]">
              <td>
                <Link to={`/evidence/${item.id}`}>{item.title}</Link>
              </td>
              <td className="measured">{item.validUntil ? formatDate(item.validUntil) : '—'}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
