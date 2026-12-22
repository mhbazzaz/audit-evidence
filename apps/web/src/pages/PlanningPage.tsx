import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Universe = { id: string; code: string; name: string; kind: string; inherentScore: number };
type Plan = { id: string; year: number; capacityHours: number; engagements: Array<{ name: string; hours: number; ownerId: string }> };

export function PlanningPage() {
  const { t } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [planDetail, setPlanDetail] = useState<{ overbooked: Array<{ ownerId: string; hours: number }>; allocatedHours: number } | null>(null);
  const [sample, setSample] = useState<string[] | null>(null);
  const universe = useQuery({ queryKey: ['universe'], queryFn: () => api<Universe[]>('/audit-universe') });
  const plans = useQuery({ queryKey: ['annual-plans'], queryFn: () => api<Plan[]>('/annual-plans') });
  const workload = useQuery({ queryKey: ['workload'], queryFn: () => api<Array<{ id: string; stage: string; name: string | null; count: number; elapsedMinutes: number; completion: boolean }>>('/workload') });
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<{ id: string }>('/auth/me') });
  const addUniverse = useMutation({
    mutationFn: (body: { code: string; name: string; kind: string }) => api('/audit-universe', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['universe'] }),
    onError: setError,
  });
  const addPlan = useMutation({
    mutationFn: (body: { year: number; capacityHours: number }) => api<Plan>('/annual-plans', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['annual-plans'] }),
    onError: setError,
  });
  const addEngagement = useMutation({
    mutationFn: (body: { planId: string; name: string; hours: number; ownerId: string; startsOn: string; endsOn: string }) =>
      api(`/annual-plans/${body.planId}/engagements`, { method: 'POST', body: JSON.stringify(body) }),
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

  if (universe.isLoading || plans.isLoading) return <LoadingBlock label={t('loadingPlanning')} />;
  if (universe.error) return <ErrorText error={universe.error} />;
  return (
    <div>
      <PageHeader title={t('planning')} scope={t('planningScope')} />
      <ErrorText error={error} />
      {access.can('audit.plan') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          addUniverse.mutate({ code: String(form.get('code') ?? ''), name: String(form.get('name') ?? ''), kind: 'PROCESS' });
        }}>
          <FormField id="uniCode" label={t('code')}><input id="uniCode" className="field" name="code" required /></FormField>
          <FormField id="uniName" label={t('name')}><input id="uniName" className="field" name="name" required /></FormField>
          <button type="submit">{t('saveUniverse')}</button>
        </form>
      ) : null}
      <Table headers={[t('code'), t('name'), t('kind'), t('inherent')]}>
        {(universe.data ?? []).map((item) => <tr key={item.id}><td>{item.code}</td><td>{item.name}</td><td>{item.kind}</td><td>{item.inherentScore}</td></tr>)}
      </Table>
      {access.can('audit.plan') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          addPlan.mutate({ year: Number(form.get('year')), capacityHours: Number(form.get('capacityHours')) });
        }}>
          <FormField id="planYear" label={t('year')}><input id="planYear" className="field" name="year" type="number" required /></FormField>
          <FormField id="planCapacity" label={t('capacityHours')}><input id="planCapacity" className="field" name="capacityHours" type="number" required /></FormField>
          <button type="submit">{t('savePlan')}</button>
        </form>
      ) : null}
      <Table headers={[t('year'), t('capacityHours'), t('planEngagements'), '']}>
        {(plans.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.year}</td>
            <td>{item.capacityHours}</td>
            <td>{item.engagements.length}</td>
            <td><button type="button" onClick={() => api<typeof planDetail & Plan>(`/annual-plans/${item.id}`).then(setPlanDetail).catch(setError)}>{t('inspect')}</button></td>
          </tr>
        ))}
      </Table>
      {access.can('audit.plan') && plans.data?.[0] && me.data ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          addEngagement.mutate({
            planId: plans.data![0].id,
            name: String(form.get('name') ?? ''),
            hours: Number(form.get('hours')),
            ownerId: me.data!.id,
            startsOn: String(form.get('startsOn') ?? ''),
            endsOn: String(form.get('endsOn') ?? ''),
          });
        }}>
          <FormField id="engName" label={t('name')}><input id="engName" className="field" name="name" required /></FormField>
          <FormField id="engHours" label={t('hours')}><input id="engHours" className="field" name="hours" type="number" required /></FormField>
          <FormField id="engStart" label={t('startsOn')}><input id="engStart" className="field" name="startsOn" type="date" required /></FormField>
          <FormField id="engEnd" label={t('endsOn')}><input id="engEnd" className="field" name="endsOn" type="date" required /></FormField>
          <button type="submit">{t('addEngagement')}</button>
        </form>
      ) : null}
      {planDetail ? <p>{t('overbooked')}: {planDetail.overbooked.length} · {t('allocatedHours')}: {planDetail.allocatedHours}</p> : null}
      {access.can('audit.plan') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          draw.mutate({
            population: String(form.get('population') ?? '').split(',').map((item) => item.trim()).filter(Boolean),
            sampleSize: Number(form.get('sampleSize')),
            seed: String(form.get('seed') ?? ''),
          });
        }}>
          <FormField id="population" label={t('samplePopulation')}><input id="population" className="field" name="population" required /></FormField>
          <FormField id="sampleSize" label={t('sampleSize')}><input id="sampleSize" className="field" name="sampleSize" type="number" required /></FormField>
          <FormField id="seed" label={t('sampleSeed')}><input id="seed" className="field" name="seed" required /></FormField>
          <button type="submit">{t('drawSample')}</button>
        </form>
      ) : null}
      {sample ? <p>{sample.join(', ')}</p> : null}
      <h3 className="section-title">{t('workload')}</h3>
      <Table headers={[t('name'), t('stage'), '#', t('elapsedMinutes'), t('status')]}>
        {(workload.data ?? []).map((item) => <tr key={item.id}><td>{item.name ?? '—'}</td><td>{item.stage}</td><td>{item.count}</td><td>{item.elapsedMinutes}</td><td>{item.completion ? t('COMPLETED') : t('OPEN')}</td></tr>)}
      </Table>
    </div>
  );
}
