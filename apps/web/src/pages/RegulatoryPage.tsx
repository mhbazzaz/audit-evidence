import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Revision = { id: string; title: string; status: string; digest: string; obligations: Array<{ code: string }>; tasks: Array<{ id: string }> };

export function RegulatoryPage() {
  const { t } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const list = useQuery({ queryKey: ['regulatory'], queryFn: () => api<Revision[]>('/regulatory-changes') });
  const current = useQuery({ queryKey: ['regulatory-current'], queryFn: () => api<Array<{ code: string }>>('/regulatory-changes/current') });
  const importCircular = useMutation({
    mutationFn: (body: Record<string, unknown>) => api('/regulatory-changes/import', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['regulatory'] }),
    onError: setError,
  });
  const approve = useMutation({
    mutationFn: (id: string) => api(`/regulatory-changes/${id}/approve`, { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['regulatory'] });
      void client.invalidateQueries({ queryKey: ['regulatory-current'] });
    },
    onError: setError,
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingRegulatory')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('regulatory')} scope={t('regulatoryScope')} />
      <ErrorText error={error} />
      <p>{t('status')}: {(current.data ?? []).length}</p>
      {access.can('regulatory.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          importCircular.mutate({
            sourceCode: String(form.get('sourceCode') ?? ''),
            sourceName: String(form.get('sourceName') ?? ''),
            jurisdiction: 'IR',
            title: String(form.get('title') ?? ''),
            language: 'fa',
            publishedAt: new Date().toISOString(),
            effectiveAt: String(form.get('effectiveAt') ?? new Date().toISOString()),
            obligations: [{ code: String(form.get('code') ?? ''), text: String(form.get('text') ?? '') }],
          });
        }}>
          <FormField id="sourceCode" label={t('code')}><input id="sourceCode" className="field" name="sourceCode" required /></FormField>
          <FormField id="sourceName" label={t('name')}><input id="sourceName" className="field" name="sourceName" required /></FormField>
          <FormField id="regTitle" label={t('title')}><input id="regTitle" className="field" name="title" required /></FormField>
          <FormField id="obCode" label={t('code')}><input id="obCode" className="field" name="code" required /></FormField>
          <FormField id="obText" label={t('gapAnalysis')}><input id="obText" className="field" name="text" required /></FormField>
          <FormField id="effectiveAt" label={t('expiresAt')}><input id="effectiveAt" className="field" name="effectiveAt" type="datetime-local" required /></FormField>
          <button type="submit">{t('importCircular')}</button>
        </form>
      ) : null}
      <Table headers={[t('title'), t('status'), t('planEngagements'), '']}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.title}</td>
            <td>{item.status}</td>
            <td>{item.tasks.length}</td>
            <td>{access.can('regulatory.manage') && item.status !== 'APPROVED' ? <button type="button" onClick={() => approve.mutate(item.id)}>{t('approveChange')}</button> : null}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
