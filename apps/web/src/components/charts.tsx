import { memo, useId, useState } from 'react';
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

function share(part: number, whole: number) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

function ChartReadout({ text }: { text: string }) {
  return (
    <p className="chart-readout" aria-live="polite">
      {text}
    </p>
  );
}

function compactAxisDate(formatted: string) {
  const parts = formatted.split(/[/\-.]/).filter(Boolean);
  if (parts.length < 2) return formatted;
  const year = parts[0].replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
  if (parts.length >= 3 && year.length === 4) return `${parts[1]}/${parts[2]}`;
  return `${parts[0]}/${parts[1]}`;
}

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
  const { formatNumber } = useI18n();
  const shown = typeof value === 'number' ? formatNumber(value) : value;
  return (
    <div className="metric" data-tone={tone ?? 'action'}>
      <span>{label}</span>
      <strong className="measured">{shown}</strong>
      {progress != null ? (
        <div
          className="meter"
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      ) : null}
      {hint ? <span className="metric-hint">{hint}</span> : null}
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
  const { t, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((row) => row.max ?? row.value));
  const selected = rows.find((row) => row.label === active);
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="rank-bars">
        {rows.map((row, index) => {
          const denom = row.max ?? max;
          const valueText = row.max
            ? t('ofMax', { value: formatNumber(row.value), max: formatNumber(row.max) })
            : formatNumber(row.value);
          return (
            <button
              key={row.label}
              type="button"
              className="rank-row chart-mark"
              aria-pressed={active === row.label}
              onMouseEnter={() => setActive(row.label)}
              onFocus={() => setActive(row.label)}
              onClick={() => setActive(row.label)}
            >
              <span className="rank-label">{row.label}</span>
              <div className="bar-track" aria-hidden="true">
                <div
                  className="bar-fill"
                  style={{
                    width: `${(row.value / Math.max(denom, 1)) * 100}%`,
                    background: tone ?? PALETTE[index % PALETTE.length],
                  }}
                />
              </div>
              <span className="measured rank-value">{valueText}</span>
            </button>
          );
        })}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noFigures')}</p> : null}
      </div>
      <ChartReadout
        text={
          selected
            ? t('selectedFigure', {
                label: selected.label,
                value: selected.max
                  ? t('ofMax', { value: formatNumber(selected.value), max: formatNumber(selected.max) })
                  : formatNumber(selected.value),
              })
            : t('chartHint')
        }
      />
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
  const { t, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const selected = rows.find((row) => row.label === active);
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="coverage-meters">
        {rows.map((row) => {
          const percent = share(row.covered, row.applicable);
          return (
            <button
              key={row.label}
              type="button"
              className="coverage-row chart-mark"
              aria-pressed={active === row.label}
              onMouseEnter={() => setActive(row.label)}
              onFocus={() => setActive(row.label)}
              onClick={() => setActive(row.label)}
            >
              <div className="coverage-head">
                <span className="rank-label">{row.label}</span>
                <span className="measured rank-value">
                  {t('coveredApplicable', {
                    covered: formatNumber(row.covered),
                    applicable: formatNumber(row.applicable),
                  })}
                </span>
              </div>
              <div
                className="meter coverage-meter"
                role="meter"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={row.applicable || 1}
                aria-valuenow={row.covered}
              >
                <span style={{ width: `${percent}%` }} />
              </div>
              <span className="coverage-share measured">{formatNumber(percent)}%</span>
            </button>
          );
        })}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noFigures')}</p> : null}
      </div>
      <ChartReadout
        text={
          selected
            ? t('selectedFigure', {
                label: selected.label,
                value: t('coveredApplicable', {
                  covered: formatNumber(selected.covered),
                  applicable: formatNumber(selected.applicable),
                }),
              })
            : t('chartHint')
        }
      />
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
  const { t, status, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((row) => row.count));
  const selected = rows.find((row) => row.key === active);
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="rank-bars">
        {rows.map((row, index) => (
          <button
            key={row.key}
            type="button"
            className="rank-row chart-mark"
            aria-pressed={active === row.key}
            onMouseEnter={() => setActive(row.key)}
            onFocus={() => setActive(row.key)}
            onClick={() => setActive(row.key)}
          >
            <span className="rank-label">{row.label ?? status(row.key)}</span>
            <div className="bar-track" aria-hidden="true">
              <div
                className="bar-fill"
                style={{
                  width: `${(row.count / max) * 100}%`,
                  background: tone ?? chartTone(row.key, index),
                }}
              />
            </div>
            <span className="measured rank-value">{formatNumber(row.count)}</span>
          </button>
        ))}
      </div>
      {!rows.length ? <p className="text-[var(--muted)]">{t('noRecords')}</p> : null}
      {rows.length ? (
        <ChartReadout
          text={
            selected
              ? t('selectedFigure', {
                  label: selected.label ?? status(selected.key),
                  value: formatNumber(selected.count),
                })
              : t('chartHint')
          }
        />
      ) : null}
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
  const { t, status, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((row) => row.count));
  const selected = rows.find((row) => row.key === active);
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      <div className="lollipop-chart">
        {rows.map((row, index) => {
          const width = `${(row.count / max) * 100}%`;
          return (
            <button
              key={row.key}
              type="button"
              className="lollipop-row chart-mark"
              aria-pressed={active === row.key}
              onMouseEnter={() => setActive(row.key)}
              onFocus={() => setActive(row.key)}
              onClick={() => setActive(row.key)}
            >
              <span className="rank-label">{status(row.key)}</span>
              <div className="lollipop-track" aria-hidden="true">
                <span
                  className="lollipop-stem"
                  style={{ width, background: chartTone(row.key, index) }}
                />
                <i
                  className="lollipop-dot"
                  style={{
                    insetInlineStart: `calc(${(row.count / max) * 100}% - 7px)`,
                    background: chartTone(row.key, index),
                  }}
                />
              </div>
              <span className="measured rank-value">{formatNumber(row.count)}</span>
            </button>
          );
        })}
        {!rows.length ? <p className="text-[var(--muted)]">{t('noFigures')}</p> : null}
      </div>
      {rows.length ? (
        <ChartReadout
          text={
            selected
              ? t('selectedFigure', { label: status(selected.key), value: formatNumber(selected.count) })
              : t('chartHint')
          }
        />
      ) : null}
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
  const { t, status, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const selected = rows.find((row) => row.key === active);
  return (
    <section className="chart-card">
      <h3>{title}</h3>
      <p className="scope">{scope}</p>
      {total ? (
        <>
          <div className="stack" role="group" aria-label={title}>
            {rows.map((row, index) => (
              <button
                key={row.key}
                type="button"
                className="stack-segment"
                aria-pressed={active === row.key}
                aria-label={`${status(row.key)} ${formatNumber(row.count)}`}
                onMouseEnter={() => setActive(row.key)}
                onFocus={() => setActive(row.key)}
                onClick={() => setActive(row.key)}
                style={{
                  width: `${(row.count / total) * 100}%`,
                  background: chartTone(row.key, index),
                }}
              />
            ))}
          </div>
          <ul className="status-breakdown">
            {rows.map((row, index) => (
              <li key={row.key}>
                <button
                  type="button"
                  className="chart-mark status-pick"
                  aria-pressed={active === row.key}
                  onMouseEnter={() => setActive(row.key)}
                  onFocus={() => setActive(row.key)}
                  onClick={() => setActive(row.key)}
                >
                  <i style={{ background: chartTone(row.key, index) }} />
                  <span>{status(row.key)}</span>
                  <b className="measured">
                    {t('shareCount', { count: formatNumber(row.count), share: formatNumber(share(row.count, total)) })}
                  </b>
                </button>
              </li>
            ))}
          </ul>
          <ChartReadout
            text={
              selected
                ? t('selectedFigure', {
                    label: status(selected.key),
                    value: t('shareCount', {
                      count: formatNumber(selected.count),
                      share: formatNumber(share(selected.count, total)),
                    }),
                  })
                : t('chartHint')
            }
          />
        </>
      ) : (
        <p className="text-[var(--muted)]">{t('noRecords')}</p>
      )}
    </section>
  );
}

export const ActivityPulse = memo(function ActivityPulse({
  title,
  scope,
  points,
}: {
  title: string;
  scope: string;
  points: Array<{ date: string; count: number }>;
}) {
  const { t, formatDate, formatNumber, locale } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const fillId = useId().replace(/:/g, '');
  const max = Math.max(1, ...points.map((point) => point.count));
  const total = points.reduce((sum, point) => sum + point.count, 0);
  const peak = points.reduce(
    (best, point) => (point.count >= best.count ? point : best),
    points[0] ?? { date: '', count: 0 },
  );
  const width = 720;
  const height = 228;
  const pad = { top: 18, right: 16, bottom: 38, left: locale === 'fa' ? 50 : 40 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;
  const xAt = (index: number) => pad.left + (points.length > 1 ? step * index : innerW / 2);
  const yAt = (count: number) => pad.top + innerH - (count / max) * innerH;
  const baseline = pad.top + innerH;
  const line = points.map((point, index) => `${index ? 'L' : 'M'} ${xAt(index)} ${yAt(point.count)}`).join(' ');
  const area = points.length
    ? `${line} L ${xAt(points.length - 1)} ${baseline} L ${xAt(0)} ${baseline} Z`
    : '';
  const ticks = [0, Math.round(max / 2), max];
  const selected = active != null ? points[active] : null;

  return (
    <section className="chart-card chart-card-wide activity-pulse">
      <div className="activity-pulse-head">
        <div>
          <h3>{title}</h3>
          <p className="scope">{scope}</p>
        </div>
        {points.length ? (
          <dl className="activity-pulse-stats">
            <div>
              <dt>{t('activityEvents')}</dt>
              <dd className="measured">{formatNumber(total)}</dd>
            </div>
            {peak.date ? (
              <div>
                <dt>{t('peakDay', { value: formatNumber(peak.count), date: formatDate(peak.date) })}</dt>
                <dd className="measured">{formatNumber(peak.count)}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>
      {points.length ? (
        <div className="activity-pulse-plot" dir="ltr">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--teal)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--teal)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => {
              const y = yAt(tick);
              return (
                <g key={tick}>
                  <line className="activity-pulse-grid" x1={pad.left} x2={width - pad.right} y1={y} y2={y} />
                  <text className="activity-pulse-axis" x={pad.left - 8} y={y + 4} textAnchor="end">
                    {formatNumber(tick)}
                  </text>
                </g>
              );
            })}
            <path className="activity-pulse-area" d={area} fill={`url(#${fillId})`} />
            <path className="activity-pulse-line" d={line} />
            {points.map((point, index) => {
              const x = xAt(index);
              const y = yAt(point.count);
              const peakDay = point.count === peak.count && peak.count > 0;
              const hitW = points.length > 1 ? step : innerW;
              const hitX = points.length > 1 ? x - step / 2 : pad.left;
              return (
                <g key={point.date}>
                  {active === index ? (
                    <line
                      className="activity-pulse-guide"
                      x1={x}
                      x2={x}
                      y1={pad.top}
                      y2={baseline}
                    />
                  ) : null}
                  <circle
                    className="activity-pulse-dot"
                    data-peak={peakDay ? 'true' : undefined}
                    data-active={active === index ? 'true' : undefined}
                    cx={x}
                    cy={y}
                    r={active === index || peakDay ? 5 : 3.5}
                  />
                  {index === 0 || index === points.length - 1 || index % 2 === 0 ? (
                    <text className="activity-pulse-axis" x={x} y={height - 12} textAnchor="middle">
                      {compactAxisDate(formatDate(point.date))}
                    </text>
                  ) : null}
                  <rect
                    className="activity-pulse-hit"
                    x={hitX}
                    y={pad.top}
                    width={hitW}
                    height={innerH}
                    tabIndex={0}
                    role="button"
                    aria-pressed={active === index}
                    aria-label={`${formatDate(point.date)} ${formatNumber(point.count)}`}
                    onMouseEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onClick={() => setActive(index)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <p className="text-[var(--muted)]">{t('noFigures')}</p>
      )}
      <ChartReadout
        text={
          selected
            ? t('selectedFigure', {
                label: formatDate(selected.date),
                value: formatNumber(selected.count),
              })
            : t('chartHint')
        }
      />
    </section>
  );
});

export function ActivityDays(props: {
  title: string;
  scope: string;
  points: Array<{ date: string; count: number }>;
}) {
  return <ActivityPulse {...props} />;
}

export function ActivityLine(props: {
  title: string;
  scope: string;
  points: Array<{ date: string; count: number }>;
}) {
  return <ActivityPulse {...props} />;
}

export function EvidenceRing({ rows }: { rows: Array<{ key: string; count: number }> }) {
  const { t, status, formatNumber } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const selected = rows.find((row) => row.key === active);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const segments = rows.reduce<Array<{ key: string; count: number; index: number; length: number; start: number }>>(
    (list, row, index) => {
      const length = (row.count / total) * circumference;
      const start = list.at(-1) ? list.at(-1)!.start + list.at(-1)!.length : 0;
      return [...list, { key: row.key, count: row.count, index, length, start }];
    },
    [],
  );
  return (
    <section className="chart-card">
      <h3>{t('evidenceByStatus')}</h3>
      <p className="scope">{t('currentEvidence')}</p>
      {total ? (
        <>
          <div className="ring-figure">
            <svg className="ring-chart" viewBox="0 0 120 120" role="img" aria-label={t('evidenceByStatus')}>
              <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--panel)" strokeWidth="14" />
              {segments.map((segment) => (
                <circle
                  key={segment.key}
                  className="ring-segment"
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={chartTone(segment.key, segment.index)}
                  strokeWidth={active === segment.key ? 16 : 14}
                  strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                  strokeDashoffset={-segment.start}
                  transform="rotate(-90 60 60)"
                  tabIndex={0}
                  role="button"
                  aria-pressed={active === segment.key}
                  aria-label={`${status(segment.key)} ${formatNumber(segment.count)}`}
                  onMouseEnter={() => setActive(segment.key)}
                  onFocus={() => setActive(segment.key)}
                  onClick={() => setActive(segment.key)}
                />
              ))}
              <text className="ring-total" x="60" y="58" textAnchor="middle">
                {formatNumber(total)}
              </text>
              <text className="ring-caption" x="60" y="74" textAnchor="middle">
                {t('evidence')}
              </text>
            </svg>
            <ul className="status-breakdown">
              {rows.map((row, index) => (
                <li key={row.key}>
                  <button
                    type="button"
                    className="chart-mark status-pick"
                    aria-pressed={active === row.key}
                    onMouseEnter={() => setActive(row.key)}
                    onFocus={() => setActive(row.key)}
                    onClick={() => setActive(row.key)}
                  >
                    <i style={{ background: chartTone(row.key, index) }} />
                    <span>{status(row.key)}</span>
                    <b className="measured">
                      {t('shareCount', { count: formatNumber(row.count), share: formatNumber(share(row.count, total)) })}
                    </b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <ChartReadout
            text={
              selected
                ? t('selectedFigure', {
                    label: status(selected.key),
                    value: t('shareCount', {
                      count: formatNumber(selected.count),
                      share: formatNumber(share(selected.count, total)),
                    }),
                  })
                : t('chartHint')
            }
          />
        </>
      ) : (
        <p className="text-[var(--muted)]">{t('noRecords')}</p>
      )}
    </section>
  );
}
