import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { Status } from '../components/ui';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { DateTimeInput, ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Revision = {
  id: string;
  title: string;
  status: string;
  digest: string;
  obligations: Array<{ code: string }>;
  tasks: Array<{ id: string }>;
};

export function RegulatoryPage() {
  const { t, locale, formatNumber } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const list = useQuery({ queryKey: ['regulatory'], queryFn: () => api<Revision[]>('/regulatory-changes') });
  const current = useQuery({
    queryKey: ['regulatory-current'],
    queryFn: () => api<Array<{ code: string }>>('/regulatory-changes/current'),
  });
  const importCircular = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api('/regulatory-changes/import', { method: 'POST', body: JSON.stringify(body) }),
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
    <div className="workspace register-workspace">
      <PageHeader
        title={t('regulatory')}
        scope={t('regulatoryScope')}
        actions={
          <>
            {access.can('regulatory.manage') ? (
              <ActionDialog title={t('importCircular')} mutation={importCircular}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    importCircular.mutate({
                      sourceCode: String(form.get('sourceCode') ?? ''),
                      sourceName: String(form.get('sourceName') ?? ''),
                      jurisdiction: String(form.get('jurisdiction')),
                      title: String(form.get('title') ?? ''),
                      language: String(form.get('language')),
                      publishedAt: new Date(String(form.get('publishedAt'))).toISOString(),
                      effectiveAt: new Date(String(form.get('effectiveAt'))).toISOString(),
                      obligations: [
                        { code: String(form.get('code') ?? ''), text: String(form.get('text') ?? '') },
                      ],
                    });
                  }}
                >
                  <FormField id="sourceCode" label={t('code')}>
                    <input id="sourceCode" className="field" name="sourceCode" required />
                  </FormField>
                  <FormField id="sourceName" label={t('name')}>
                    <input id="sourceName" className="field" name="sourceName" required />
                  </FormField>
                  <FormField id="regTitle" label={t('title')}>
                    <input id="regTitle" className="field" name="title" required />
                  </FormField>
                  <FormField id="jurisdiction" label={locale === 'fa' ? 'حوزه قضایی' : 'Jurisdiction'}>
                    <input className="field" id="jurisdiction" required name="jurisdiction" defaultValue="IR"/>
                  </FormField>
                  <FormField id="language" label={locale === 'fa' ? 'زبان سند' : 'Document language'}>
                    <select className="field" id="language" name="language" defaultValue={locale}>
                      <option value="fa">فارسی</option><option value="en">English</option>
                    </select>
                  </FormField>
                  <FormField id="publishedAt" label={locale === 'fa' ? 'تاریخ انتشار' : 'Published on'}>
                    <DateTimeInput id="publishedAt" name="publishedAt" required />
                  </FormField>
                  <FormField id="obCode"  label={locale === 'fa' ? 'کد الزام' : 'Obligation code'}>
                    <input id="obCode" className="field" name="code" required />
                  </FormField>
                  <FormField id="obText" label={locale === 'fa' ? 'متن الزام' : 'Obligation text'}>
                    <textarea id="obText" className="field" name="text" required />
                  </FormField>
                  <FormField id="effectiveAt" label={locale === 'fa' ? 'تاریخ اجرا' : 'Effective from'}>
                    <DateTimeInput id="effectiveAt" name="effectiveAt" required />
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('importCircular')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />
      <p className="formula">
        {locale === 'fa' ? 'الزامات جاری' : 'Current obligations'} · {formatNumber((current.data ?? []).length)}
      </p>

      <Table headers={[t('title'), t('status'), locale === 'fa' ? 'کارها' : 'Tasks', '']}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.title}</td>
            <td>
              <Status value={item.status} />
            </td>
            <td className="tabular">{formatNumber(item.tasks.length)}</td>
            <td>
              {access.can('regulatory.manage') && item.status !== 'APPROVED' ? (
                <button type="button" onClick={() => approve.mutate(item.id)}>
                  {t('approveChange')}
                </button>
              ) : null}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
