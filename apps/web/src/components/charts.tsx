import { useI18n } from '../i18n/I18nProvider';
import { chartTone } from '../lib/analytics';

const PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
];

export function Metric({
  label,
  value,
  hint,
  tone,
  progress,
}: {
  label: string;
  value: string | number;
  hint?: string;
  progress?: number | null;
  tone?: 'ok' | 'gold' | 'action' | 'danger';
}) {
  return (
    <div className="metric" data-tone={tone}>
      <span className="text-[var(--muted)]">{label}</span>
      <strong className="measured">{value}</strong>
      {progress != null && <progress aria-label={label} value={progress} max="100" />}
      {hint ? <span className="text-[13px] text-[var(--muted)]">{hint}</span> : null}
    </div>
  );
}

export function HorizontalBars({
  title,
  scope,
  rows,
  tone,
}: {
  title: string;
  scope: string;
  rows: Array<{ label: string; value: number; max?: number }>;
  tone?: string;
}) {
  const { t } = useI18n();
  const max = Math.max(1, ...rows.map((row) => row.max ?? row.value));
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="rank-bars">
        {rows.map((row, index) => {
          const denom = row.max ?? max;
          return (
            <div key={row.label} className="rank-row">
              <span className="rank-label">{row.label}</span>
              <div className="bar-track" aria-hidden="true">
                <div
                  className="bar-fill"
                  style={{
                    width: `${(row.value / Math.max(denom, 1)) * 100}%`,
                    background: tone ?? PALETTE[index % PALETTE.length],
                    animationDelay: `${index * 80}ms`,
                  }}
                />
              </div>
              <span className="measured rank-value">
                {row.max ? t('ofMax', { value: row.value, max: row.max }) : row.value}
              </span>
            </div>
          );
        })}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noFigures')}</p> : null}
      </div>
    </section>
  );
}

export function GroupedBars({
  title,
  scope,
  rows,
}: {
  title: string;
  scope: string;
  rows: Array<{ label: string; covered: number; applicable: number }>;
}) {
  const { t } = useI18n();
  const max = Math.max(1, ...rows.map((row) => row.applicable));
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="grouped-bars">
        {rows.map((row, index) => (
          <div key={row.label} className="grouped-row">
            <div className="rank-row grouped-head">
              <span className="rank-label">{row.label}</span>
              <span className="measured rank-value">
                {t('coveredApplicable', { covered: row.covered, applicable: row.applicable })}
              </span>
            </div>
            <div className="grouped-pair" aria-hidden="true">
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${(row.applicable / max) * 100}%`,
                    background: 'var(--chart-4)',
                    animationDelay: `${index * 80}ms`,
                  }}
                />
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${(row.covered / max) * 100}%`,
                    background: 'var(--ok)',
                    animationDelay: `${index * 80 + 40}ms`,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noFigures')}</p> : null}
      </div>
      {rows.length ? (
        <div className="legend">
          <span>
            <i style={{ background: 'var(--chart-4)' }} />
            {t('applicable')}
          </span>
          <span>
            <i style={{ background: 'var(--ok)' }} />
            {t('covered')}
          </span>
        </div>
      ) : null}
    </section>
  );
}

export function ColumnChart({
  title,
  scope,
  rows,
  tone,
}: {
  title: string;
  scope: string;
  rows: Array<{ key: string; count: number; label?: string }>;
  tone?: string;
}) {
  const { t, status } = useI18n();
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div
        className="rank-bars"
        role="img"
        aria-label={rows.map((row) => `${row.label ?? status(row.key)} ${row.count}`).join(', ')}
      >
        {rows.map((row, index) => (
          <div key={row.key} className="rank-row">
            <span className="rank-label">{row.label ?? status(row.key)}</span>
            <div className="bar-track" aria-hidden="true">
              <div
                className="bar-fill"
                style={{
                  width: `${(row.count / max) * 100}%`,
                  background: tone ?? chartTone(row.key, index),
                  animationDelay: `${index * 70}ms`,
                }}
              />
            </div>
            <span className="measured rank-value">{row.count}</span>
          </div>
        ))}
      </div>
      {!rows.length ? <p className="text-[var(--muted)]">{t('noRecords')}</p> : null}
    </section>
  );
}

export function LollipopChart({
  title,
  scope,
  rows,
}: {
  title: string;
  scope: string;
  rows: Array<{ key: string; count: number }>;
}) {
  const { t, status } = useI18n();
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="lollipop-chart">
        {rows.map((row, index) => (
          <div key={row.key} className="lollipop-row">
            <span>{status(row.key)}</span>
            <div className="lollipop-track" aria-hidden="true">
              <span
                className="lollipop-stem"
                style={{
                  width: `${(row.count / max) * 100}%`,
                  background: chartTone(row.key, index),
                  animationDelay: `${index * 70}ms`,
                }}
              />
              <span
                className="lollipop-dot"
                style={{
                  insetInlineStart: `clamp(0px, calc(${(row.count / max) * 100}% - 7px), 100% - 14px)`,
                  background: chartTone(row.key, index),
                }}
              />
            </div>
            <span className="measured">{row.count}</span>
          </div>
        ))}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noRecords')}</p> : null}
      </div>
    </section>
  );
}

export function StackedStatus({
  title,
  scope,
  rows,
}: {
  title: string;
  scope: string;
  rows: Array<{ key: string; count: number }>;
}) {
  const { t, status } = useI18n();
  const total = rows.reduce((sum, row) => sum + row.count, 0) || 1;
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div
        className="stack"
        role="img"
        aria-label={rows.map((row) => `${status(row.key)} ${row.count}`).join(', ')}
      >
        {rows.map((row, index) => (
          <span
            key={row.key}
            style={{
              width: `${(row.count / total) * 100}%`,
              background: chartTone(row.key, index),
              animationDelay: `${index * 70}ms`,
            }}
          />
        ))}
      </div>
      <div className="legend">
        {rows.map((row, index) => (
          <span key={row.key}>
            <i style={{ background: chartTone(row.key, index) }} />
            {status(row.key)} {row.count}
          </span>
        ))}
        {!rows.length ? <span>{t('noRecords')}</span> : null}
      </div>
    </section>
  );
}

export function ActivityLine({
  title,
  scope,
  points,
}: {
  title: string;
  scope: string;
  points: Array<{ date: string; count: number }>;
}) {
  const { t, formatDate } = useI18n();
  const max = Math.max(1, ...points.map((point) => point.count));
  const width = 360;
  const height = 168;
  const padLeft = 28;
  const padRight = 8;
  const padTop = 12;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const coords = points.map((point, index) => {
    const x = padLeft + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW);
    const y = padTop + plotH - (point.count / max) * plotH;
    return { x, y, ...point };
  });
  const line = coords.map((point) => `${point.x},${point.y}`).join(' L ');
  const area = `M ${padLeft},${padTop + plotH} L ${coords.map((point) => `${point.x},${point.y}`).join(' L ')} L ${padLeft + plotW},${padTop + plotH} Z`;
  const peak = coords.reduce(
    (best, point) => (point.count >= best.count ? point : best),
    coords[0] ?? { x: 0, y: 0, date: '', count: 0 },
  );
  const ticks = max === 1 ? [0, 1] : [0, Math.round(max / 2), max];
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <svg
        className="line-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}. ${t('peak', { value: peak.count })}`}
      >
        {ticks.map((tick) => {
          const y = padTop + plotH - (tick / max) * plotH;
          return (
            <g key={tick}>
              <line
                className="grid"
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke="var(--rule)"
                strokeWidth="1"
              />
              <text className="axis-label" x={padLeft - 6} y={y + 3} textAnchor="end">
                {tick}
              </text>
            </g>
          );
        })}
        <polyline
          fill="none"
          stroke="var(--rule)"
          strokeWidth="1"
          points={`${padLeft},${padTop + plotH} ${padLeft + plotW},${padTop + plotH}`}
        />
        <path className="area" d={area} fill="color-mix(in srgb, var(--cool) 18%, transparent)" />
        <path className="draw" d={`M ${line}`} fill="none" stroke="var(--cool)" strokeWidth="2.5" />
        {coords.map((point, index) => (
          <circle
            key={point.date}
            className="dot"
            cx={point.x}
            cy={point.y}
            r={point.count === max ? 4.5 : 3.5}
            fill="var(--surface)"
            stroke="var(--cool)"
            strokeWidth="2"
            style={{ animationDelay: `${240 + index * 35}ms` }}
          />
        ))}
        {peak.date ? (
          <text className="peak-label" x={Math.min(peak.x + 8, width - 36)} y={Math.max(peak.y - 8, 12)}>
            {peak.count}
          </text>
        ) : null}
      </svg>
      <div className="mt-2 flex justify-between text-[12px] text-[var(--muted)]">
        <span>{points[0] ? formatDate(points[0].date) : ''}</span>
        <span className="measured">{t('peak', { value: peak.count })}</span>
        <span>{points.at(-1) ? formatDate(points.at(-1)!.date) : ''}</span>
      </div>
    </section>
  );
}

export function EvidenceRing({ rows }: { rows: Array<{ key: string; count: number }> }) {
  const { status, t } = useI18n();
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const segments = rows.map((row, i) => ({
    ...row,
    start: rows.slice(0, i).reduce((sum, item) => sum + item.count, 0),
    color: chartTone(row.key, i),
  }));
  return (
    <section className="chart-card">
      <h3>{t('evidenceByStatus')}</h3>
      <p className="scope">{t('currentEvidence')}</p>
      {total ? (
        <div className="breakdown">
          <div className="evidence-ring">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              {segments.map((row) => (
                <circle
                  key={row.key}
                  cx="50"
                  cy="50"
                  r="42"
                  strokeWidth="12"
                  fill="none"
                  stroke={row.color}
                  pathLength={total}
                  strokeDasharray={`${row.count} ${total}`}
                  strokeDashoffset={-row.start}
                  transform="rotate(-90 50 50)"
                />
              ))}
            </svg>
            <strong>{total}</strong>
          </div>
          <ul>
            {segments.map((row) => (
              <li key={row.key}>
                <i style={{ background: row.color }} />
                {status(row.key)}
                <b>{row.count}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>{t('noFigures')}</p>
      )}
    </section>
  );
}
