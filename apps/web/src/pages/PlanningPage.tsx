import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { HorizontalBars } from '../components/charts';
import { DateInput, ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { todayIso } from '../lib/dates';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Universe = { id: string; code: string; name: string; kind: string; inherentScore: number };
type Plan = {
  id: string;
  year: number;
  capacityHours: number;
  engagements: Array<{ name: string; hours: number; ownerId: string }>;
};

export function PlanningPage() {
  const { t, locale, formatNumber, formatPlain } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [planDetail, setPlanDetail] = useState<{
    overbooked: Array<{ ownerId: string; hours: number }>;
    allocatedHours: number;
  } | null>(null);
  const [sample, setSample] = useState<string[] | null>(null);
  const [view, setView] = useState(0);
  const universe = useQuery({
    queryKey: ['universe'],
    queryFn: () => api<Universe[]>('/audit-universe'),
    enabled: view === 0,
  });
  const plans = useQuery({
    queryKey: ['annual-plans'],
    queryFn: () => api<Plan[]>('/annual-plans'),
    enabled: view === 1,
  });
  const workload = useQuery({
    queryKey: ['workload'],
    queryFn: () =>
      api<
        Array<{
          id: string;
          stage: string;
          name: string | null;
          count: number;
          elapsedMinutes: number;
          completion: boolean;
        }>
      >('/workload'),
    enabled: view === 3,
  });
  const addUniverse = useMutation({
    mutationFn: (body: { code: string; name: string; kind: string }) =>
      api('/audit-universe', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['universe'] }),
    onError: setError,
  });
  const addPlan = useMutation({
    mutationFn: (body: { year: number; capacityHours: number }) =>
      api<Plan>('/annual-plans', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['annual-plans'] }),
    onError: setError,
  });
  const addEngagement = useMutation({
    mutationFn: (body: {
      planId: string;
      name: string;
      hours: number;
      ownerId: string;
      startsOn: string;
      endsOn: string;
    }) => api(`/annual-plans/${body.planId}/engagements`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (data) => {
      setPlanDetail(data as typeof planDetail);
      void client.invalidateQueries({ queryKey: ['annual-plans'] });
    },
    onError: setError,
  });
  const draw = useMutation({
    mutationFn: (body: { population: string[]; sampleSize: number; seed: string }) =>
      api<{ selected: string[] }>('/samples', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (data) => setSample(data.selected),
    onError: setError,
  });

  if ((view === 0 && universe.isLoading) || (view === 1 && plans.isLoading) || (view === 3 && workload.isLoading)) {
    return <LoadingBlock label={t('loadingPlanning')} />;
  }
  if (universe.error || plans.error || workload.error) {
    return <ErrorText error={universe.error || plans.error || workload.error} />;
  }
  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('planning')} scope={t('planningScope')} />
      <ErrorText error={error} />
      <Views
        active={view}
        onActive={setView}
        sections={[
          {
            title: locale === 'fa' ? 'دامنه ممیزی' : 'Audit universe',
            content: (
              <>
                {access.can('audit.plan') ? (
                  <ActionDialog title={t('newUniverse')} mutation={addUniverse}>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        addUniverse.mutate({
                          code: String(form.get('code') ?? ''),
                          name: String(form.get('name') ?? ''),
                          kind: String(form.get('kind')),
                        });
                      }}
                    >
                      <FormField id="uniKind" label={t('kind')}>
                        <select name="kind" id="uniKind" className="field">
                          <option value="PROCESS">{locale === 'fa' ? 'فرایند' : 'Process'}</option>
                          <option value="ASSET">{locale === 'fa' ? 'دارایی' : 'Asset'}</option>
                          <option value="UNIT">{locale === 'fa' ? 'واحد' : 'Unit'}</option>
                        </select>
                      </FormField>
                      <FormField id="uniCode"  label={t('code')}>
                        <input id="uniCode" className="field" name="code" required />
                      </FormField>
                      <FormField id="uniName" label={t('name')}>
                        <input id="uniName" className="field" name="name" required />
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('saveUniverse')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
                <Table headers={[t('code'), t('name'), t('kind'), t('inherent')]}>
                  {(universe.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.code}</td>
                      <td>{item.name}</td>
                      <td>{item.kind}</td>
                      <td className="tabular">{formatNumber(item.inherentScore)}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
          {
            title: locale === 'fa' ? 'برنامه‌های سالانه' : 'Annual plans',
            content: (
              <>
                {access.can('audit.plan') ? (
                  <ActionDialog title={t('newPlan')} mutation={addPlan}>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        addPlan.mutate({
                          year: Number(form.get('year')),
                          capacityHours: Number(form.get('capacityHours')),
                        });
                      }}
                    >
                      <FormField id="planYear" label={t('year')}>
                        <input id="planYear" className="field" name="year" type="number" required />
                      </FormField>
                      <FormField id="planCapacity" label={t('capacityHours')}>
                        <input id="planCapacity" className="field" name="capacityHours" type="number" required />
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('savePlan')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
                <Table headers={[t('year'), t('capacityHours'), t('planEngagements'), '']}>
                  {(plans.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="tabular">{formatPlain(item.year)}</td>
                      <td className="tabular">{formatNumber(item.capacityHours)}</td>
                      <td className="tabular">{formatNumber(item.engagements.length)}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() =>
                            api<typeof planDetail & Plan>(`/annual-plans/${item.id}`)
                              .then(setPlanDetail)
                              .catch(setError)
                          }
                        >
                          {t('inspect')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
                {access.can('audit.plan') && plans.data?.[0] && access.me.data ? (
                  <ActionDialog title={t('addEngagement')} mutation={addEngagement} secondary>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        addEngagement.mutate({
                          planId: String(form.get('planId')),
                          name: String(form.get('name') ?? ''),
                          hours: Number(form.get('hours')),
                          ownerId: access.me.data!.id,
                          startsOn: String(form.get('startsOn') ?? ''),
                          endsOn: String(form.get('endsOn') ?? ''),
                        });
                      }}
                    >
                      <FormField id="engPlan" label={t('year')}>
                        <select id="engPlan" name="planId" required className="field">
                          {plans.data.map((row) => (
                            <option key={row.id} value={row.id}>
                              {formatPlain(row.year)}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField id="engName" label={t('name')}>
                        <input id="engName" className="field" name="name" required />
                      </FormField>
                      <FormField id="engHours" label={t('hours')}>
                        <input id="engHours" className="field" name="hours" type="number" required />
                      </FormField>
                      <FormField id="engStart" label={t('startsOn')}>
                        <DateInput id="engStart" name="startsOn" required defaultValue={todayIso()} />
                      </FormField>
                      <FormField id="engEnd" label={t('endsOn')}>
                        <DateInput id="engEnd" name="endsOn" required defaultValue={todayIso(30)} />
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('addEngagement')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
                {planDetail ? (
                  <p>
                    {t('overbooked')}: {formatNumber(planDetail.overbooked.length)} · {t('allocatedHours')}:{' '}
                    {formatNumber(planDetail.allocatedHours)}
                  </p>
                ) : null}
              </>
            ),
          },
          {
            title: locale === 'fa' ? 'نمونه‌گیری' : 'Sampling',
            content: (
              <>
                {access.can('audit.plan') ? (
                  <ActionDialog title={t('drawSample')} mutation={draw}>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        draw.mutate({
                          population: String(form.get('population') ?? '')
                            .split(',')
                            .map((item) => item.trim())
                            .filter(Boolean),
                          sampleSize: Number(form.get('sampleSize')),
                          seed: String(form.get('seed') ?? ''),
                        });
                      }}
                    >
                      <FormField id="population" label={t('samplePopulation')}>
                        <input id="population" className="field" name="population" required />
                      </FormField>
                      <FormField id="sampleSize" label={t('sampleSize')}>
                        <input id="sampleSize" className="field" name="sampleSize" type="number" required />
                      </FormField>
                      <FormField id="seed" label={t('sampleSeed')}>
                        <input id="seed" className="field" name="seed" required />
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('drawSample')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
                {sample ? <p>{sample.join(', ')}</p> : null}
              </>
            ),
          },
          {
            title: t('workload'),
            content: (
              <>
                {(workload.data ?? []).length ? (
                  <div className="mb-4">
                    <HorizontalBars
                      title={t('workload')}
                      scope={locale === 'fa' ? 'تعداد کارهای باز در هر مرحله' : 'Open work items by stage'}
                      rows={(workload.data ?? []).map((item) => ({
                        label: item.name ?? item.stage,
                        value: item.count,
                      }))}
                    />
                  </div>
                ) : null}
                <Table headers={[t('name'), t('stage'), '#', t('elapsedMinutes'), t('status')]}>
                  {(workload.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.name ?? '—'}</td>
                      <td>{item.stage}</td>
                      <td className="tabular">{formatNumber(item.count)}</td>
                      <td className="tabular">{formatNumber(item.elapsedMinutes)}</td>
                      <td>{item.completion ? t('COMPLETED') : t('OPEN')}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
