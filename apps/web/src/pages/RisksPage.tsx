import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { Status } from '../components/ui';
import { FormEvent, Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { HorizontalBars } from '../components/charts';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Risk = {
  id: string;
  code: string;
  title: string;
  status: string;
  assessments: Array<{ kind: string; score: number; likelihood: number; impact: number }>;
};

export function RisksPage() {
  const { t, locale, formatNumber } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [cell, setCell] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const risks = useQuery({
    queryKey: ['risks', page],
    queryFn: () => api<Paged<Risk>>(listPath('/risks', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const heatmap = useQuery({
    queryKey: ['risk-heatmap', cell],
    queryFn: () =>
      api<{
        cells: Record<string, number>;
        total: number;
        drilldown: Array<{ id: string; code: string; title: string; score: number }>;
      }>(`/risks/heatmap${cell ? `?cell=${cell}` : ''}`),
  });
  const kris = useQuery({
    queryKey: ['kris'],
    queryFn: () =>
      api<
        Array<{
          id: string;
          code: string;
          name: string;
          threshold: number;
          observations: Array<{ value: number }>;
        }>
      >('/kris'),
  });
  const create = useMutation({
    mutationFn: (body: { code: string; title: string }) =>
      api<{ id: string }>('/risks', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['risks'] }),
    onError: setError,
  });
  const assess = useMutation({
    mutationFn: ({
      id,
      kind,
      likelihood,
      impact,
      justification,
    }: {
      id: string;
      kind: 'INHERENT' | 'RESIDUAL';
      likelihood: number;
      impact: number;
      justification: string;
    }) =>
      api(`/risks/${id}/assessments`, {
        method: 'POST',
        body: JSON.stringify({ kind, likelihood, impact, justification }),
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['risks'] });
      void client.invalidateQueries({ queryKey: ['risk-heatmap'] });
    },
    onError: setError,
  });
  const createKri = useMutation({
    mutationFn: (body: { code: string; name: string; unit: string; threshold: number }) =>
      api('/kris', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['kris'] }),
    onError: setError,
  });

  if (risks.isLoading) return <LoadingBlock label={t('loadingRisks')} />;
  if (risks.error) return <ErrorText error={risks.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('risks')}
        scope={t('risksScope')}
        actions={
          <>
            {access.can('risk.manage') ? (
              <ActionDialog title={t('newRisk')} mutation={create}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    create.mutate({
                      code: String(form.get('code') ?? ''),
                      title: String(form.get('title') ?? ''),
                    });
                  }}
                >
                  <FormField id="riskCode" label={t('code')}>
                    <input id="riskCode" className="field" name="code" required />
                  </FormField>
                  <FormField id="riskTitle" label={t('title')}>
                    <input id="riskTitle" className="field" name="title" required />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('saveRisk')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />
      <ErrorText error={heatmap.error || kris.error} />
      <section className="risk-overview">
        <div className="matrix-copy">
          <h3>{t('heatmap')}</h3>
          <p>
            {locale === 'fa'
              ? 'اگر ریسک باقی‌مانده ارزیابی نشده باشد، ریسک ذاتی نشان داده می‌شود. برای دیدن موارد، یک عدد را انتخاب کنید.'
              : 'Select a count to see the risks. The matrix uses inherent scores until a residual score is available.'}
          </p>
          <div className="matrix-key">
            {[t('LOW'), t('MEDIUM'), t('HIGH'), t('CRITICAL')].map((label, index) => (
              <span key={index}>
                <i data-band={index} />
                {label}
              </span>
            ))}
          </div>
          {cell && (
            <button className="btn" type="button" onClick={() => setCell(null)}>
              {t('dismiss')} · {cell}
            </button>
          )}
        </div>
        <div className="matrix" dir="ltr">
          <span>{locale === 'fa' ? 'احتمال' : 'Likelihood'}</span>
          {[5, 4, 3, 2, 1].map((y) => (
            <Fragment key={y}>
              <b>{formatNumber(y)}</b>
              {[1, 2, 3, 4, 5].map((x) => {
                const key = y + 'x' + x;
                const count = heatmap.data?.cells[key] ?? 0;
                const score = x * y;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!count}
                    aria-pressed={key === cell}
                    aria-label={key + ' · ' + count}
                    data-band={score >= 20 ? 3 : score >= 10 ? 2 : score >= 5 ? 1 : 0}
                    onMouseEnter={() => setHoverCell(key)}
                    onFocus={() => setHoverCell(key)}
                    onClick={() => setCell(cell === key ? null : key)}
                  >
                    {count ? formatNumber(count) : '·'}
                  </button>
                );
              })}
            </Fragment>
          ))}
          <b style={{ gridColumn: 2 }} />
          {[1, 2, 3, 4, 5].map((x) => (
            <b key={x}>{formatNumber(x)}</b>
          ))}
          <span>{locale === 'fa' ? 'اثر' : 'Impact'}</span>
        </div>
        <p className="chart-readout" aria-live="polite">
          {hoverCell
            ? t('selectedFigure', {
                label: hoverCell,
                value: formatNumber(heatmap.data?.cells[hoverCell] ?? 0),
              })
            : t('chartHint')}
        </p>
      </section>
      {cell && heatmap.data && (
        <Table headers={[t('code'), t('title'), locale === 'fa' ? 'امتیاز' : 'Score']}>
          {heatmap.data.drilldown.map((item) => (
            <tr key={item.id}>
              <td>
                <Link to={'/risks/' + item.id}>{item.code}</Link>
              </td>
              <td>{item.title}</td>
              <td className="tabular">{formatNumber(item.score)}</td>
            </tr>
          ))}
        </Table>
      )}
      <h3 className="section-title">{locale === 'fa' ? 'فهرست ریسک' : 'Risk register'}</h3>
      {!risks.data?.items.length ? (
        <Empty title={t('noRecords')} />
      ) : (
        <Table headers={[t('code'), t('title'), t('status'), t('inherent'), t('residual'), '']}>
          {risks.data.items.map((item) => {
            const inherent = item.assessments.find((row) => row.kind === 'INHERENT');
            const residual = item.assessments.find((row) => row.kind === 'RESIDUAL');
            return (
              <tr key={item.id}>
                <td>
                  <Link to={`/risks/${item.id}`}>{item.code}</Link>
                </td>
                <td>{item.title}</td>
                <td>
                  <Status value={item.status} />
                </td>
                <td className="tabular" dir="ltr">{inherent ? `${formatNumber(inherent.likelihood)}×${formatNumber(inherent.impact)}=${formatNumber(inherent.score)}` : '—'}</td>
                <td className="tabular" dir="ltr">{residual ? `${formatNumber(residual.likelihood)}×${formatNumber(residual.impact)}=${formatNumber(residual.score)}` : '—'}</td>
                <td>
                  {access.can('risk.manage') ? (
                    <ActionDialog
                      title={locale === 'fa' ? 'ارزیابی ریسک' : 'Assess risk'}
                      mutation={assess}
                      secondary
                    >
                      <form
                        className="task-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          assess.mutate({
                            id: item.id,
                            kind: form.get('kind') === 'RESIDUAL' ? 'RESIDUAL' : 'INHERENT',
                            likelihood: Number(form.get('likelihood')),
                            impact: Number(form.get('impact')),
                            justification: String(form.get('reason')),
                          });
                        }}
                      >
                        <strong>
                          {item.code} · {item.title}
                        </strong>
                        <label>
                          {t('kind')}
                          <select name="kind" className="field">
                            <option value="INHERENT">{t('inherent')}</option>
                            <option value="RESIDUAL">{t('residual')}</option>
                          </select>
                        </label>
                        <label>
                          {locale === 'fa' ? 'احتمال' : 'Likelihood'} (1–5)
                          <input type="number" className="field" min="1" max="5" name="likelihood" required />
                        </label>
                        <label>
                          {locale === 'fa' ? 'اثر' : 'Impact'} (1–5)
                          <input type="number" className="field" min="1" max="5" name="impact" required />
                        </label>
                        <label>
                          {t('rationale')}
                          <textarea className="field" name="reason" required />
                        </label>
                        <button className="btn-primary" type="submit">
                          {locale === 'fa' ? 'ثبت ارزیابی' : 'Save assessment'}
                        </button>
                      </form>
                    </ActionDialog>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <Pagination
        page={risks.data?.page ?? 1}
        pageCount={risks.data?.pageCount ?? 1}
        total={risks.data?.total ?? 0}
        onPage={setPage}
      />
      {(kris.data ?? []).some((item) => item.observations[0]) ? (
        <div className="mt-6">
          <HorizontalBars
            title={t('kris')}
            scope={locale === 'fa' ? 'آخرین مقدار در مقایسه با آستانه' : 'Latest observation against the threshold'}
            rows={(kris.data ?? [])
              .filter((item) => item.observations[0])
              .map((item) => ({
                label: `${item.code} ${item.name}`,
                value: item.observations[0]!.value,
                max: Math.max(item.threshold, item.observations[0]!.value, 1),
              }))}
          />
        </div>
      ) : null}
      <h3 className="section-title">{t('kris')}</h3>
      {access.can('risk.manage') ? (
        <ActionDialog title={t('newKri')} mutation={createKri}>
          <form
            className="task-form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              createKri.mutate({
                code: String(form.get('code') ?? ''),
                name: String(form.get('name') ?? ''),
                unit: 'count',
                threshold: Number(form.get('threshold')),
              });
            }}
          >
            <FormField id="kriCode" label={t('code')}>
              <input id="kriCode" className="field" name="code" required />
            </FormField>
            <FormField id="kriName" label={t('name')}>
              <input id="kriName" className="field" name="name" required />
            </FormField>
            <FormField id="kriThreshold" label={t('threshold')}>
              <input id="kriThreshold" className="field" name="threshold" type="number" required />
            </FormField>
            <button className="btn-primary" type="submit">
              {t('saveKri')}
            </button>
          </form>
        </ActionDialog>
      ) : null}
      <Table
        headers={[t('code'), t('name'), t('threshold'), locale === 'fa' ? 'آخرین مقدار' : 'Latest observation']}
      >
        {(kris.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.code}</td>
            <td>{item.name}</td>
            <td className="tabular">{formatNumber(item.threshold)}</td>
            <td className="tabular">{item.observations[0] ? formatNumber(item.observations[0].value) : '—'}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
