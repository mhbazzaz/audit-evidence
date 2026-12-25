import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Rule = {
  id: string;
  code: string;
  title: string;
  revision: number;
  evaluator: string;
  frequency: string;
  active: boolean;
};

export function ControlTestsPage() {
  const { t, locale, formatPlain } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [last, setLast] = useState<string>('');
  const [evaluator, setEvaluator] = useState('PRIVILEGED_MFA');
  const needsControl = evaluator === 'ACCESS_REVIEW' || evaluator === 'POLICY_REVIEW';
  const fa = locale === 'fa';
  const labels: Record<string, string> = {
    PRIVILEGED_MFA: fa ? 'احراز هویت چندعاملی حساب‌های ممتاز' : 'Privileged account MFA',
    BACKUP: fa ? 'پشتیبان‌گیری' : 'Backup jobs',
    ACCESS_REVIEW: fa ? 'بازبینی دسترسی' : 'Access review',
    VULN_SLA: fa ? 'مهلت رفع آسیب‌پذیری' : 'Vulnerability deadlines',
    POLICY_REVIEW: fa ? 'بازبینی خط‌مشی' : 'Policy review',
  };
  const controls = useQuery({
    queryKey: ['rule-controls'],
    queryFn: () => api<Paged<{ id: string; title: string; code: string }>>('/controls?pageSize=100'),
    enabled: needsControl && access.can('control.read'),
  });
  const rules = useQuery({
    queryKey: ['control-tests', page],
    queryFn: () => api<Paged<Rule>>(listPath('/control-tests', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const create = useMutation({
    mutationFn: (body: {
      code: string;
      title: string;
      evaluator: string;
      frequency: string;
      adapterCode?: string;
      controlId?: string;
    }) => api('/control-tests', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['control-tests'] }),
    onError: setError,
  });
  const run = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'simulate' | 'execute' }) =>
      api<{ result?: string; evaluation?: { result: string; reason: string }; reason?: string }>(
        `/control-tests/${id}/${action}`,
        { method: 'POST' },
      ),
    onSuccess: (data) =>
      setLast(`${data.evaluation?.result ?? data.result ?? ''} ${data.evaluation?.reason ?? data.reason ?? ''}`),
    onError: setError,
  });

  if (rules.isLoading) return <LoadingBlock label={t('loadingControlTests')} />;
  if (rules.error) return <ErrorText error={rules.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('controlTests')}
        scope={t('controlTestsScope')}
        actions={
          <>
            {access.can('controltest.manage') ? (
              <ActionDialog title={t('newRule')} mutation={create}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    create.mutate({
                      code: String(form.get('code') ?? ''),
                      title: String(form.get('title') ?? ''),
                      evaluator: String(form.get('evaluator') ?? 'PRIVILEGED_MFA'),
                      frequency: String(form.get('frequency')),
                      controlId: String(form.get('controlId') ?? '') || undefined,
                      adapterCode: String(form.get('adapterCode') ?? '') || undefined,
                    });
                  }}
                >
                  <FormField id="ruleCode" label={t('code')}>
                    <input id="ruleCode" className="field" name="code" required />
                  </FormField>
                  <FormField id="ruleTitle" label={t('title')}>
                    <input id="ruleTitle" className="field" name="title" required />
                  </FormField>
                  <FormField id="evaluator" label={t('evaluator')}>
                    <select
                      id="evaluator"
                      className="field"
                      name="evaluator"
                      value={evaluator}
                      onChange={(event) => setEvaluator(event.target.value)}
                    >
                      {Object.entries(labels).map(([key, title]) => (
                        <option value={key} key={key}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="frequency" label={fa ? 'دوره اجرا' : 'Frequency'}>
                    <select id="frequency" name="frequency" className="field" defaultValue="DAILY">
                      <option value="HOURLY">{fa ? 'ساعتی' : 'Hourly'}</option>
                      <option value="DAILY">{fa ? 'روزانه' : 'Daily'}</option>
                      <option value="WEEKLY">{fa ? 'هفتگی' : 'Weekly'}</option>
                    </select>
                  </FormField>
                  {needsControl ? (
                    <FormField id="controlId" label={t('controls')}>
                      <select id="controlId" name="controlId" required className="field">
                        <option value="">—</option>
                        {controls.data?.items.map((c) => (
                          <option value={c.id} key={c.id}>
                            {c.code} · {c.title}
                          </option>
                        ))}
                      </select>
                      <ErrorText error={controls.error} />
                    </FormField>
                  ) : (
                    <FormField id="adapterCode" label={t('adapter')}>
                      <input id="adapterCode" className="field" name="adapterCode" required />
                    </FormField>
                  )}
                  <button className="btn-primary" type="submit">
                    {t('saveRule')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />
      {last ? <p className="formula">{last}</p> : null}

      {!rules.data?.items.length ? (
        <Empty title={t('noRecords')} />
      ) : (
        <Table headers={[t('code'), t('title'), t('revision'), t('evaluator'), '']}>
          {rules.data.items.map((item) => (
            <tr key={item.id}>
              <td>{item.code}</td>
              <td>{item.title}</td>
              <td className="tabular">{formatPlain(item.revision)}</td>
              <td>{labels[item.evaluator] ?? item.evaluator}</td>
              <td>
                <button type="button" onClick={() => run.mutate({ id: item.id, action: 'simulate' })}>
                  {t('simulate')}
                </button>
                {access.can('controltest.manage') && item.active ? (
                  <button type="button" onClick={() => run.mutate({ id: item.id, action: 'execute' })}>
                    {t('execute')}
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination
        page={rules.data?.page ?? 1}
        pageCount={rules.data?.pageCount ?? 1}
        total={rules.data?.total ?? 0}
        onPage={setPage}
      />
    </div>
  );
}
