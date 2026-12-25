import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Detail = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  evidence: Array<{ evidence: { id: string; title: string; status: string } }>;
  mappings: Array<{
    id: string;
    strength: string;
    status: string;
    applicability: string;
    rationale: string;
    targetControl: { code: string; title: string };
    targetStandard: { code: string; version: string };
  }>;
};

export function CommonControlDetailPage() {
  const { id } = useParams();
  const { status, t } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['common-control', id],
    queryFn: () => api<Detail>(`/common-controls/${id}`),
    enabled: Boolean(id),
  });
  const controls = useQuery({
    queryKey: ['controls-all'],
    queryFn: () => api<{ items: Array<{ id: string; code: string; title: string }> }>('/controls?pageSize=100'),
  });
  const evidence = useQuery({
    queryKey: ['evidence-all'],
    queryFn: () => api<{ items: Array<{ id: string; title: string }> }>('/evidence?pageSize=100'),
  });
  const attach = useMutation({
    mutationFn: (evidenceId: string) =>
      api(`/common-controls/${id}/evidence`, { method: 'POST', body: JSON.stringify({ evidenceId }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['common-control', id] }),
    onError: setError,
  });
  const createMapping = useMutation({
    mutationFn: (body: { targetControlId: string; strength: string; rationale: string }) =>
      api('/framework-mappings', { method: 'POST', body: JSON.stringify({ ...body, commonControlId: id }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['common-control', id] }),
    onError: setError,
  });
  const approve = useMutation({
    mutationFn: (mappingId: string) => api(`/framework-mappings/${mappingId}/approve`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['common-control', id] }),
    onError: setError,
  });
  const retire = useMutation({
    mutationFn: (mappingId: string) => api(`/framework-mappings/${mappingId}/retire`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['common-control', id] }),
    onError: setError,
  });

  if (query.isLoading) return <LoadingBlock label={t('loadingCommonControls')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const data = query.data!;
  return (
    <div className="workspace register-workspace">
      <PageHeader title={`${data.code} · ${data.title}`} scope={data.description ?? t('commonControlsScope')} />
      <ErrorText error={error} />
      <Views
        sections={[
          {
            title: t('evidence'),
            content: (
              <>
                <Table headers={[t('title'), t('status')]}>
                  {data.evidence.map((item) => (
                    <tr key={item.evidence.id}>
                      <td>{item.evidence.title}</td>
                      <td>
                        <Status value={item.evidence.status} />
                      </td>
                    </tr>
                  ))}
                </Table>
                {access.can('control.manage') ? (
                  <ActionDialog title={t('attachEvidence')} mutation={attach}>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        attach.mutate(String(new FormData(event.currentTarget).get('evidenceId') ?? ''));
                      }}
                    >
                      <FormField id="commonEvidence" label={t('evidence')}>
                        <select id="commonEvidence" className="field" name="evidenceId" required>
                          {(evidence.data?.items ?? []).map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.title}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('attachEvidence')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
              </>
            ),
          },
          {
            title: t('mappings'),
            content: (
              <>
                <Table
                  headers={[
                    t('standards'),
                    t('controls'),
                    t('mappingStrength'),
                    t('status'),
                    t('applicability'),
                    '',
                  ]}
                >
                  {data.mappings.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.targetStandard.code} {item.targetStandard.version}
                      </td>
                      <td>{item.targetControl.code}</td>
                      <td>{status(item.strength.toUpperCase())}</td>
                      <td>
                        <Status value={item.status} />
                      </td>
                      <td>{status(item.applicability.toUpperCase())}</td>
                      <td>
                        {access.can('control.manage') && item.status === 'DRAFT' ? (
                          <button type="button" onClick={() => approve.mutate(item.id)}>
                            {t('approveMapping')}
                          </button>
                        ) : null}
                        {access.can('control.manage') && item.status === 'APPROVED' ? (
                          <button type="button" onClick={() => retire.mutate(item.id)}>
                            {t('retireMapping')}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </Table>
                {access.can('control.manage') ? (
                  <ActionDialog title={t('newMapping')} mutation={createMapping}>
                    <form
                      className="task-form"
                      onSubmit={(event: FormEvent<HTMLFormElement>) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        createMapping.mutate({
                          targetControlId: String(form.get('targetControlId') ?? ''),
                          strength: String(form.get('strength') ?? 'FULL'),
                          rationale: String(form.get('rationale') ?? ''),
                        });
                      }}
                    >
                      <FormField id="mapControl" label={t('controls')}>
                        <select id="mapControl" className="field" name="targetControlId" required>
                          {(controls.data?.items ?? []).map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code} {item.title}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField id="mapStrength" label={t('mappingStrength')}>
                        <select id="mapStrength" className="field" name="strength" defaultValue="FULL">
                          <option value="FULL">FULL</option>
                          <option value="PARTIAL">PARTIAL</option>
                          <option value="RELATED">RELATED</option>
                        </select>
                      </FormField>
                      <FormField id="mapRationale" label={t('rationale')}>
                        <input id="mapRationale" className="field" name="rationale" required />
                      </FormField>
                      <button className="btn-primary" type="submit">
                        {t('saveMapping')}
                      </button>
                    </form>
                  </ActionDialog>
                ) : null}
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
