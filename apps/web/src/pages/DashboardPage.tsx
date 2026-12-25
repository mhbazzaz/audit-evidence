import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccess } from '../lib/useAccess';
import { IconReports } from '../components/icons';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { type Analytics } from '../lib/analytics';
import { listPath, type Paged } from '../lib/list';
import { ActivityPulse, EvidenceRing, GroupedBars, LollipopChart } from '../components/charts';
import { Empty, ErrorText, LoadingBlock, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type ControlRow = {
  id: string;
  code: string;
  title: string;
  status: string;
  standard: { code: string };
};

type AuditRow = {
  id: string;
  name: string;
  status: string;
  endsOn: string;
  owner: { displayName: string };
};

type RequestRow = {
  id: string;
  evidenceNeeded: string;
  status: string;
  overdue: boolean;
  dueDate: string;
  audit: { name: string };
  control: { code: string };
};

type Notice = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
};

function ReadinessRing({ percent }: { percent: number | null }) {
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const value = percent == null ? 0 : Math.max(0, Math.min(100, percent));
  return (
    <svg className="readiness-ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r={radius} fill="none" stroke="var(--panel)" strokeWidth="7" />
      <circle
        cx="36"
        cy="36"
        r={radius}
        fill="none"
        stroke="var(--action)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
        transform="rotate(-90 36 36)"
      />
    </svg>
  );
}

export function DashboardPage() {
  const { t, formatDate, formatDateTime, formatNumber, status } = useI18n();
  const access = useAccess();
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Analytics>('/compliance/dashboard') });
  const controls = useQuery({
    queryKey: ['controls', 'dashboard-coverage'],
    queryFn: () => api<Paged<ControlRow>>(listPath('/controls', { page: 1, pageSize: 100 })),
    enabled: access.can('control.read'),
  });
  const audits = useQuery({
    queryKey: ['audits', 'dashboard'],
    queryFn: () => api<Paged<AuditRow>>(listPath('/audits', { page: 1, pageSize: 50 })),
    enabled: access.can('audit.read'),
  });
  const requests = useQuery({
    queryKey: ['requests', 'dashboard'],
    queryFn: () => api<Paged<RequestRow>>(listPath('/audit-requests', { page: 1, pageSize: 50 })),
    enabled: access.can('audit.read'),
  });
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Notice[]>('/notifications'),
  });

  const data = query.data;
  const coverageRows = useMemo(() => {
    const missingIds = new Set((data?.missingControls ?? []).map((item) => item.id));
    return (controls.data?.items ?? [])
      .filter((item) => item.status === 'ACTIVE')
      .map((item) => ({ ...item, covered: !missingIds.has(item.id) }))
      .sort((a, b) => Number(a.covered) - Number(b.covered));
  }, [controls.data?.items, data?.missingControls]);
  const openRequests = useMemo(
    () => (requests.data?.items ?? []).filter((item) => !['ACCEPTED', 'CLOSED', 'CANCELLED'].includes(item.status)),
    [requests.data?.items],
  );
  const overdueRequests = useMemo(
    () => (requests.data?.items ?? []).filter((item) => item.overdue),
    [requests.data?.items],
  );
  const deadlines = useMemo(
    () => [...openRequests].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5),
    [openRequests],
  );
  const upcomingAudits = useMemo(
    () =>
      [...(audits.data?.items ?? [])]
        .filter((item) => item.status !== 'CLOSED')
        .sort((a, b) => a.endsOn.localeCompare(b.endsOn))
        .slice(0, 3),
    [audits.data?.items],
  );

  if (query.isLoading) return <LoadingBlock label={t('loadingReadiness')} />;
  if (query.error) return <ErrorText error={query.error} />;
  if (!data) return <LoadingBlock label={t('loadingReadiness')} />;
  const readiness = data.readinessPercent === null ? t('nA') : `${formatNumber(data.readinessPercent)}%`;
  const approved = data.evidenceByStatus.find((row) => row.key === 'APPROVED')?.count ?? 0;
  const auditCount = data.auditsByStatus.reduce((sum, row) => sum + row.count, 0);
  const windowStart = data.activityByDay[0]?.date;
  const windowEnd = data.activityByDay.at(-1)?.date;

  return (
    <div className="fin-workspace">
      <header className="fin-mast">
        <div>
          <h2>{t('auditOperations')}</h2>
          <p>{t('readinessScope')}</p>
        </div>
        <article className="fin-readiness">
          <ReadinessRing percent={data.readinessPercent} />
          <div>
            <h3>{t('auditReadiness')}</h3>
            <strong>{readiness}</strong>
            <small>
              <bdi>{formatNumber(data.covered)} / {formatNumber(data.applicable)}</bdi> {t('coveredControls')}
            </small>
          </div>
        </article>
        <div className="fin-period">
          {windowStart && windowEnd ? (
            <b>
              {formatDate(windowStart)} – {formatDate(windowEnd)}
            </b>
          ) : null}
          <span>{t('activityWindow')}</span>
          {access.can('report.generate') ? (
            <p>
              <Link className="btn" to="/reports">
                <IconReports />
                {t('reports')}
              </Link>
            </p>
          ) : null}
        </div>
      </header>

      <section className="fin-board">
        <article className="fin-coverage">
          <h3>{t('controlCoverage')}</h3>
          {coverageRows.length ? (
            coverageRows.slice(0, 8).map((item) => (
              <Link key={item.id} className="fin-row" data-state={item.covered ? 'ok' : 'gap'} to={`/controls/${item.id}`}>
                <code>{item.code}</code>
                <span>
                  {item.title} · {item.standard.code}
                </span>
                <b>{item.covered ? t('covered') : t('missing')}</b>
              </Link>
            ))
          ) : (
            <Empty title={t('allCovered')} />
          )}
          <div className="fin-standards">
            {data.coverageByStandard.map((row) => {
              const width = row.applicable ? Math.round((row.covered / row.applicable) * 100) : 0;
              return (
                <div className="fin-std" key={row.code}>
                  <div>
                    {row.code}, {row.name}
                    <div className="fin-bar">
                      <i style={{ width: `${width}%` }} />
                    </div>
                  </div>
                  <b dir="ltr">
                    {formatNumber(row.covered)} / {formatNumber(row.applicable)}
                  </b>
                </div>
              );
            })}
          </div>
        </article>
        <aside className="fin-attention">
          <h3>{t('needsAttention')}</h3>
          {data.missingControls.map((control) => (
            <div className="fin-issue" key={control.id}>
              <Link to={`/controls/${control.id}`}>
                <b>{control.code}</b>
              </Link>
              <span>
                {control.title} · {control.standard}
              </span>
            </div>
          ))}
          <div className="fin-issue">
            <b>
              {formatNumber(data.openFindings)} {t('openFindings')}
            </b>
            <span>{t('reviewsPending', { count: formatNumber(data.pendingReviews) })}</span>
          </div>
          <div className="fin-issue">
            <b>
              {formatNumber(data.expired)} {t('expiredEvidence')}
            </b>
            <span>
              {t('missingEvidence')}: {formatNumber(data.missing)}
            </span>
          </div>
          {overdueRequests.length ? (
            <div className="fin-issue">
              <b>
                {t('overdueRequests')}: {formatNumber(overdueRequests.length)}
              </b>
            </div>
          ) : null}
        </aside>
      </section>

      <section className="fin-figures" aria-label={t('operationalOverview')}>
        <div>
          <span>{t('auditsOnLedger')}</span>
          <strong>{formatNumber(auditCount)}</strong>
        </div>
        <div>
          <span>{t('approvedEvidence')}</span>
          <strong>{formatNumber(approved)}</strong>
        </div>
        <div className="warn">
          <span>{t('pendingReviews')}</span>
          <strong>{formatNumber(data.pendingReviews)}</strong>
        </div>
        <div>
          <span>{t('openRequests')}</span>
          <strong>{formatNumber(requests.data ? openRequests.length : 0)}</strong>
        </div>
        <div className="risk">
          <span>{t('openFindings')}</span>
          <strong>{formatNumber(data.openFindings)}</strong>
        </div>
      </section>

      <ActivityPulse title={t('ledgerActivity')} scope={t('activity14')} points={data.activityByDay} />

      <section className="fin-lower">
        <div className="fin-block">
          <h3>{t('recentActivity')}</h3>
          {(notices.data?.length ?? 0) === 0 ? (
            <Empty title={t('noRecentActivity')} />
          ) : (
            notices.data!.slice(0, 6).map((item) => (
              <div className="fin-event" key={item.id}>
                <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                <div>
                  {item.href ? <Link to={item.href}>{item.title}</Link> : <b>{item.title}</b>}
                  <span>{item.body}</span>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="fin-block">
          <h3>{t('upcomingDeadlines')}</h3>
          {deadlines.length === 0 && upcomingAudits.length === 0 ? (
            <Empty title={t('noDeadlines')} />
          ) : (
            <>
              {deadlines.map((item) => (
                <div className="fin-due" key={item.id}>
                  <div>
                    <Link to={`/requests/${item.id}`}>{item.evidenceNeeded}</Link>
                    <small>
                      {item.audit.name} · {item.control.code} · {status(item.status)}
                      {item.overdue ? ` · ${status('OVERDUE')}` : ''}
                    </small>
                  </div>
                  <time dateTime={item.dueDate}>{formatDate(item.dueDate)}</time>
                </div>
              ))}
              {upcomingAudits.map((item) => (
                <div className="fin-due" key={item.id}>
                  <div>
                    <Link to={`/audits/${item.id}`}>{item.name}</Link>
                    <small>
                      {item.owner.displayName} · {status(item.status)}
                    </small>
                  </div>
                  <time dateTime={item.endsOn}>{formatDate(item.endsOn)}</time>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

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
        <EvidenceRing rows={data.evidenceByStatus} />
      </div>
      <LollipopChart title={t('findingsBySeverity')} scope={t('allFindings')} rows={data.findingsBySeverity} />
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
      <h3 className="section-title mt-6">{t('expiring30')}</h3>
      {data.expiringSoon.length === 0 ? (
        <Empty title={t('noneExpiring')} />
      ) : (
        <Table headers={[t('evidence'), t('validUntil')]}>
          {data.expiringSoon.map((item) => (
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
