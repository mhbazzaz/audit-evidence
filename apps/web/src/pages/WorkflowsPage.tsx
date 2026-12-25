import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { Status } from '../components/ui';
import { X } from 'lucide-react';
import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';
import { WorkflowDesigner } from '../components/WorkflowDesigner';
import {
  emptyLanes,
  graphToLanes,
  lanesToGraph,
  sequentialAssignees,
  type DesignerLane,
  type WorkflowGraph,
} from '../lib/workflowGraph';

type Definition = {
  id: string;
  code: string;
  name: string;
  engine: string;
  revisions: Array<{ id: string; revision: number; status: string; graph: WorkflowGraph }>;
};
type Instance = {
  id: string;
  businessKey: string;
  state: string;
  engine: string;
  remoteState: string | null;
  revision: { revision: number };
  tasks: Array<{ stepId: string; status: string; assigneeId: string | null }>;
};

function rolesReady(lanes: DesignerLane[]) {
  const roles = sequentialAssignees(lanes).map((role) => role.trim());
  return roles.length > 0 && roles.every(Boolean);
}

function WorkflowForm({
  lanes,
  onLanes,
  includeIdentity,
  roles,
}: {
  lanes: DesignerLane[];
  onLanes: (lanes: DesignerLane[]) => void;
  includeIdentity: boolean;
  roles: string[];
}) {
  const { t } = useI18n();
  return (
    <>
      {includeIdentity ? (
        <>
          <FormField id="wfCode" label={t('code')}>
            <input id="wfCode" className="field" name="code" required />
          </FormField>
          <FormField id="wfName" label={t('name')}>
            <input id="wfName" className="field" name="name" required />
          </FormField>
        </>
      ) : null}
      <WorkflowDesigner lanes={lanes} onChange={onLanes} roles={roles} />
    </>
  );
}

export function WorkflowsPage() {
  const { status, t, locale, formatPlain } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState(0);
  const [createLanes, setCreateLanes] = useState<DesignerLane[]>(emptyLanes);
  const [edit, setEdit] = useState<{ id: string; lanes: DesignerLane[] } | null>(null);
  const editDialog = useRef<HTMLDialogElement>(null);
  const editTitleId = useId();
  const list = useQuery({
    queryKey: ['workflow-definitions'],
    queryFn: () => api<Definition[]>('/workflow-definitions'),
  });
  const instances = useQuery({
    queryKey: ['workflow-instances'],
    queryFn: () => api<Instance[]>('/workflow-instances'),
  });
  const assignees = useQuery({
    queryKey: ['workflow-assignees'],
    queryFn: () => api<Array<{ name: string }>>('/workflow-assignees'),
  });
  const roleNames = (assignees.data ?? []).map((role) => role.name);
  const create = useMutation({
    mutationFn: (body: { code: string; name: string; graph: WorkflowGraph }) =>
      api('/workflow-definitions', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      setCreateLanes(emptyLanes());
      return client.invalidateQueries({ queryKey: ['workflow-definitions'] });
    },
    onError: setError,
  });
  const revise = useMutation({
    mutationFn: ({ id, graph }: { id: string; graph: WorkflowGraph }) =>
      api(`/workflow-definitions/${id}/revisions`, { method: 'POST', body: JSON.stringify({ graph }) }),
    onSuccess: () => {
      setEdit(null);
      return client.invalidateQueries({ queryKey: ['workflow-definitions'] });
    },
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
      api<{ engine: string; remote: string; path: string[] }>(
        `/workflow-definitions/${id}/revisions/${revisionId}/simulate`,
        { method: 'POST' },
      ),
    onSuccess: (data) => setNote(t('simulateResult', { path: data.path.join(' → ') })),
    onError: setError,
  });
  const start = useMutation({
    mutationFn: ({ id, businessKey }: { id: string; businessKey: string }) =>
      api(`/workflow-definitions/${id}/instances`, { method: 'POST', body: JSON.stringify({ businessKey }) }),
    onSuccess: () => {
      setNote(t('workflowStarted'));
      setTab(1);
      return client.invalidateQueries({ queryKey: ['workflow-instances'] });
    },
    onError: setError,
  });
  const complete = useMutation({
    mutationFn: ({ id, stepId }: { id: string; stepId: string }) =>
      api(`/workflow-instances/${id}/tasks/${stepId}/complete`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-instances'] }),
    onError: setError,
  });
  const retry = useMutation({
    mutationFn: (id: string) => api(`/workflow-instances/${id}/retry-remote`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['workflow-instances'] }),
    onError: setError,
  });

  useEffect(() => {
    const dialog = editDialog.current;
    if (!dialog) return;
    if (edit && !dialog.open) dialog.showModal();
    if (!edit && dialog.open) dialog.close();
  }, [edit]);

  if (list.isLoading) return <LoadingBlock label={t('loadingWorkflows')} />;
  if (list.error) return <ErrorText error={list.error} />;
  const busy = simulate.isPending || publish.isPending || start.isPending || complete.isPending || retry.isPending;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('workflows')}
        scope={t('workflowsScope')}
        actions={
          <>
            {access.can('workflow.manage') ? (
              <ActionDialog title={t('newWorkflow')} mutation={create} wide>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    if (!rolesReady(createLanes)) {
                      setError(new Error(t('missingRoles')));
                      return;
                    }
                    create.mutate({
                      graph: lanesToGraph(createLanes),
                      code: String(form.get('code') ?? ''),
                      name: String(form.get('name') ?? ''),
                    });
                  }}
                >
                  <ErrorText error={error} />
                  <WorkflowForm lanes={createLanes} onLanes={setCreateLanes} includeIdentity roles={roleNames} />
                  <button className="btn-primary" type="submit">
                    {t('saveWorkflow')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error || instances.error} />
      {note ? <p className="formula">{note}</p> : null}

      <Views
        active={tab}
        onActive={setTab}
        sections={[
          {
            title: locale === 'fa' ? 'تعریف گردش‌کارها' : 'Definitions',
            content: (
              <>
                <Table headers={[t('code'), t('name'), t('engine'), t('revision'), t('status'), '']}>
                  {(list.data ?? []).flatMap((item) =>
                    item.revisions.map((revision) => {
                      const lanes = graphToLanes(revision.graph);
                      return (
                        <tr key={revision.id}>
                          <td>{item.code}</td>
                          <td>{item.name}</td>
                          <td>{item.engine}</td>
                          <td className="tabular">{formatPlain(revision.revision)}</td>
                          <td>
                            <Status value={revision.status} />
                          </td>
                          <td className="workflow-row-actions">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => simulate.mutate({ id: item.id, revisionId: revision.id })}
                            >
                              {t('simulate')}
                            </button>
                            {access.can('workflow.manage') && lanes ? (
                              <button type="button" onClick={() => setEdit({ id: item.id, lanes })}>
                                {t('editWorkflow')}
                              </button>
                            ) : null}
                            {access.can('workflow.manage') && revision.status === 'DRAFT' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => publish.mutate({ id: item.id, revisionId: revision.id })}
                              >
                                {t('publish')}
                              </button>
                            ) : null}
                            {access.can('workflow.manage') && revision.status === 'PUBLISHED' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => start.mutate({ id: item.id, businessKey: `ui-${Date.now()}` })}
                              >
                                {t('startWorkflow')}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    }),
                  )}
                </Table>
              </>
            ),
          },
          {
            title: locale === 'fa' ? 'اجراهای گردش‌کار' : 'Runs',
            content: (
              <>
                <Table headers={[t('businessKey'), t('revision'), t('status'), t('remoteState'), '']}>
                  {(instances.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.businessKey}</td>
                      <td className="tabular">{formatPlain(item.revision.revision)}</td>
                      <td>{item.state}</td>
                      <td>{item.remoteState ? status(item.remoteState.toUpperCase()) : '—'}</td>
                      <td className="workflow-row-actions">
                        {item.tasks
                          .filter((task) => task.status === 'OPEN')
                          .map((task) => (
                            <button
                              key={task.stepId}
                              type="button"
                              disabled={busy}
                              onClick={() => complete.mutate({ id: item.id, stepId: task.stepId })}
                            >
                              {t('completeTask')}
                              {task.assigneeId ? ` · ${task.assigneeId}` : ''}
                            </button>
                          ))}
                        {item.remoteState === 'REMOTE_START_FAILED' ? (
                          <button type="button" disabled={busy} onClick={() => retry.mutate(item.id)}>
                            {t('retryRemote')}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
        ]}
      />
      <dialog
        className="create-dialog task-sheet workflow-dialog"
        ref={editDialog}
        aria-labelledby={editTitleId}
        onCancel={(event) => {
          if (revise.isPending) event.preventDefault();
        }}
        onClose={() => setEdit(null)}
      >
        {edit ? (
          <>
            <header>
              <h3 id={editTitleId}>{t('editWorkflow')}</h3>
              <button
                type="button"
                className="tool"
                aria-label={t('dismiss')}
                disabled={revise.isPending}
                onClick={() => setEdit(null)}
              >
                <X size={18} />
              </button>
            </header>
            <div className="workflow-edit-dialog-body">
              <p className="scope">{t('editWorkflowScope')}</p>
              <ErrorText error={error} />
              <WorkflowDesigner
                lanes={edit.lanes}
                onChange={(lanes) => setEdit({ ...edit, lanes })}
                roles={roleNames}
              />
              <div className="workflow-inspector-actions">
                <button className="btn" type="button" onClick={() => setEdit(null)}>
                  {t('dismiss')}
                </button>
                <button
                  className="btn-primary"
                  type="button"
                  disabled={revise.isPending}
                  onClick={() => {
                    if (!rolesReady(edit.lanes)) {
                      setError(new Error(t('missingRoles')));
                      return;
                    }
                    revise.mutate({ id: edit.id, graph: lanesToGraph(edit.lanes) });
                  }}
                >
                  {t('saveRevision')}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </dialog>
    </div>
  );
}
