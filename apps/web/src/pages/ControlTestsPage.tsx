import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, FormField, LoadingBlock, PageHeader, Pagination, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Rule = { id: string; code: string; title: string; revision: number; evaluator: string; frequency: string; active: boolean };

export function ControlTestsPage() {
  const { t } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [last, setLast] = useState<string>('');
  const rules = useQuery({
    queryKey: ['control-tests', page],
    queryFn: () => api<Paged<Rule>>(listPath('/control-tests', { page, pageSize: LIST_PAGE_SIZE })),
  });
  const create = useMutation({
    mutationFn: (body: { code: string; title: string; evaluator: string; frequency: string; adapterCode?: string }) =>
      api('/control-tests', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['control-tests'] }),
    onError: setError,
  });
  const run = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'simulate' | 'execute' }) =>
      api<{ result?: string; evaluation?: { result: string; reason: string }; reason?: string }>(`/control-tests/${id}/${action}`, { method: 'POST' }),
    onSuccess: (data) => setLast(`${data.evaluation?.result ?? data.result ?? ''} ${data.evaluation?.reason ?? data.reason ?? ''}`),
    onError: setError,
  });

  if (rules.isLoading) return <LoadingBlock label={t('loadingControlTests')} />;
  if (rules.error) return <ErrorText error={rules.error} />;
  return (
    <div>
      <PageHeader title={t('controlTests')} scope={t('controlTestsScope')} />
      <ErrorText error={error} />
      {last ? <p className="formula">{last}</p> : null}
      {access.can('controltest.manage') ? (
        <form
          className="panel form-grid"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            create.mutate({
              code: String(form.get('code') ?? ''),
              title: String(form.get('title') ?? ''),
              evaluator: String(form.get('evaluator') ?? 'PRIVILEGED_MFA'),
              frequency: 'DAILY',
              adapterCode: String(form.get('adapterCode') ?? '') || undefined,
            });
          }}
        >
          <FormField id="ruleCode" label={t('code')}><input id="ruleCode" className="field" name="code" required /></FormField>
          <FormField id="ruleTitle" label={t('title')}><input id="ruleTitle" className="field" name="title" required /></FormField>
          <FormField id="evaluator" label={t('evaluator')}>
            <select id="evaluator" className="field" name="evaluator">
              <option value="PRIVILEGED_MFA">PRIVILEGED_MFA</option>
              <option value="BACKUP">BACKUP</option>
              <option value="ACCESS_REVIEW">ACCESS_REVIEW</option>
              <option value="VULN_SLA">VULN_SLA</option>
              <option value="POLICY_REVIEW">POLICY_REVIEW</option>
            </select>
          </FormField>
          <FormField id="adapterCode" label={t('adapter')}><input id="adapterCode" className="field" name="adapterCode" /></FormField>
          <button type="submit">{t('saveRule')}</button>
        </form>
      ) : null}
      {!rules.data?.items.length ? <Empty title={t('noRecords')} /> : (
        <Table headers={[t('code'), t('title'), t('revision'), t('evaluator'), '']}>
          {rules.data.items.map((item) => (
            <tr key={item.id}>
              <td>{item.code}</td>
              <td>{item.title}</td>
              <td>{item.revision}</td>
              <td>{item.evaluator}</td>
              <td>
                <button type="button" onClick={() => run.mutate({ id: item.id, action: 'simulate' })}>{t('simulate')}</button>
                {access.can('controltest.manage') ? <button type="button" onClick={() => run.mutate({ id: item.id, action: 'execute' })}>{t('execute')}</button> : null}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination page={rules.data?.page ?? 1} pageCount={rules.data?.pageCount ?? 1} total={rules.data?.total ?? 0} onPage={setPage} />
    </div>
  );
}
