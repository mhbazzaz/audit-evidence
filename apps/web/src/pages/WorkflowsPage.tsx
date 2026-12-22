import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Definition = {
  id: string;
  code: string;
  name: string;
  engine: string;
  revisions: Array<{ id: string; revision: number; status: string }>;
};
type Instance = {
  id: string;
  businessKey: string;
  state: string;
  engine: string;
  remoteState: string | null;
  revision: { revision: number };
  tasks: Array<{ stepId: string; status: string }>;
};

function reviewGraph(assignees: string[]) {
  return { steps: [
    { id: 'start', type: 'start', next: ['review0'] },
    ...assignees.map((assignee, i) => ({
      id: 'review' + i, type: 'task', assignee, next: [i + 1 === assignees.length ? 'end' : 'review' + (i + 1)],
    })),
    { id: 'end', type: 'end' },
  ] };
}

export function WorkflowsPage() {
  const { t, locale } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState('');
  const list = useQuery({ queryKey: ['workflow-definitions'], queryFn: () => api<Definition[]>('/workflow-definitions') });
  const instances = useQuery({ queryKey: ['workflow-instances'], queryFn: () => api<Instance[]>('/workflow-instances') });
  const create = useMutation({
    mutationFn: (body: { code: string; name: string; graph: ReturnType<typeof reviewGraph> }) =>
      api('/workflow-definitions', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-definitions'] }),
    onError: setError,
  });
  const publish = useMutation({
    mutationFn: ({ id, revisionId }: { id: string; revisionId: string }) =>
      api(`/workflow-definitions/${id}/revisions/${revisionId}/publish`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-definitions'] }),
    onError: setError,
  });
  const simulate = useMutation({
    mutationFn: ({ id, revisionId }: { id: string; revisionId: string }) =>
      api<{ engine: string; remote: string; path: string[] }>(`/workflow-definitions/${id}/revisions/${revisionId}/simulate`, { method: 'POST' }),
    onSuccess: (data) => setNote(`${data.engine} · ${data.remote} · ${data.path.join(' → ')}`),
    onError: setError,
  });
  const start = useMutation({
    mutationFn: ({ id, businessKey }: { id: string; businessKey: string }) =>
      api(`/workflow-definitions/${id}/instances`, { method: 'POST', body: JSON.stringify({ businessKey }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-instances'] }),
    onError: setError,
  });
  const complete = useMutation({
    mutationFn: ({ id, stepId }: { id: string; stepId: string }) => api(`/workflow-instances/${id}/tasks/${stepId}/complete`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-instances'] }),
    onError: setError,
  });
  const retry = useMutation({
    mutationFn: (id: string) => api(`/workflow-instances/${id}/retry-remote`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-instances'] }),
    onError: setError,
  });

  if (list.isLoading) return <LoadingBlock label={t('loadingWorkflows')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('workflows')} scope={t('workflowsScope')} />
      <ErrorText error={error} />
      {note ? <p className="formula">{note}</p> : null}
      {access.can('workflow.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const roles = String(form.get('roles')).split(/[,،]/).map(role => role.trim()).filter(Boolean);
          if (!roles.length) return;
          create.mutate({ graph: reviewGraph(roles), code: String(form.get('code') ?? ''), name: String(form.get('name') ?? '') });
        }}>
          <FormField id="wfCode" label={t('code')}><input id="wfCode" className="field" name="code" required /></FormField>
          <FormField id="wfName" label={t('name')}><input id="wfName" className="field" name="name" required /></FormField>
          <FormField id="roles" label={locale === 'fa' ? 'ترتیب نقش‌های تأییدکننده با ویرگول' : 'Reviewer roles in order, separated by commas'}>
            <input id="roles" name="roles" className="field" defaultValue="Reviewer" required />
          </FormField>
          <button type="submit">{t('saveWorkflow')}</button>
        </form>
      ) : null}
      <Table headers={[t('code'), t('name'), t('engine'), t('revision'), t('status'), '']}>
        {(list.data ?? []).flatMap((item) =>
          item.revisions.map((revision) => (
            <tr key={revision.id}>
              <td>{item.code}</td>
              <td>{item.name}</td>
              <td>{item.engine}</td>
              <td>{revision.revision}</td>
              <td>{revision.status}</td>
              <td>
                <button type="button" onClick={() => simulate.mutate({ id: item.id, revisionId: revision.id })}>{t('simulate')}</button>
                {access.can('workflow.manage') && revision.status === 'DRAFT' ? (
                  <button type="button" onClick={() => publish.mutate({ id: item.id, revisionId: revision.id })}>{t('publish')}</button>
                ) : null}
                {access.can('workflow.manage') && revision.status === 'PUBLISHED' ? (
                  <button type="button" onClick={() => start.mutate({ id: item.id, businessKey: `ui-${Date.now()}` })}>{t('startWorkflow')}</button>
                ) : null}
              </td>
            </tr>
          )),
        )}
      </Table>
      <Table headers={[t('businessKey'), t('revision'), t('status'), t('remoteState'), '']}>
        {(instances.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.businessKey}</td>
            <td>{item.revision.revision}</td>
            <td>{item.state}</td>
            <td>{item.remoteState}</td>
            <td>
              {item.tasks.filter((task) => task.status === 'OPEN').map((task) => (
                <button key={task.stepId} type="button" onClick={() => complete.mutate({ id: item.id, stepId: task.stepId })}>{t('completeTask')}</button>
              ))}
              {item.remoteState === 'REMOTE_START_FAILED' ? (
                <button type="button" onClick={() => retry.mutate(item.id)}>{t('retryRemote')}</button>
              ) : null}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
