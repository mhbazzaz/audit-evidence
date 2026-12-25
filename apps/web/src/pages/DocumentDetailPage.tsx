import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api, downloadFile } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

export function DocumentDetailPage() {
  const { t, formatPlain } = useI18n();
  const access = useAccess();
  const canManage = access.can('document.manage');
  const { id } = useParams();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: ['document', id],
    queryFn: () =>
      api<{
        title: string;
        status: string;
        versions: Array<{ version: number; fileName: string; status: string; extractedText: string | null }>;
      }>(`/documents/${id}`),
  });
  const addVersion = useMutation({
    mutationFn: (form: FormData) => api(`/documents/${id}/versions`, { method: 'POST', body: form }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['document', id] });
      void client.invalidateQueries({ queryKey: ['documents'] });
      void client.invalidateQueries({ queryKey: ['evidence'] });
    },
  });

  async function onVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await addVersion.mutateAsync(new FormData(form));
      form.reset();
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  if (query.isLoading) return <LoadingBlock label={t('loadingDocument')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const document = query.data!;
  const current = document.versions[0];
  return (
    <div className="work-grid record-workspace">
      <div>
        <PageHeader title={document.title} scope={t('versionN', { version: formatPlain(current?.version ?? 1) })} />
        <Status value={document.status} />
        <pre className="mt-4 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-[var(--radius)] border border-[var(--rule)] bg-[var(--surface)] p-4">
          {current?.extractedText || t('extractionPending')}
        </pre>
        <h3 className="section-title mt-6">{t('versions')}</h3>
        <ul className="record-list">
          {document.versions.map((version) => (
            <li key={version.version} className="flex justify-between gap-3">
              <span>{t('versionFile', { file: version.fileName, version: formatPlain(version.version) })}</span>
              <Status value={version.status} />
            </li>
          ))}
        </ul>
      </div>
      <aside className="inspector-stack">
        <div className="panel review-stack">
          <h3>{t('fileActions')}</h3>
          <button
            className="btn-primary"
            type="button"
            onClick={() =>
              downloadFile(`/documents/${id}/download`, current?.fileName ?? 'document').catch((err) => setError(err))
            }
          >
            {t('downloadCurrent')}
          </button>
          <ErrorText error={error} />
        </div>
        {canManage ? (
        <form onSubmit={onVersion} className="panel">
          <h3>{t('uploadNewVersion')}</h3>
          <FormField id="file" label={t('file')}>
            <input id="file" name="file" type="file" required className="field" />
          </FormField>
          <button className="btn" type="submit">{t('saveVersion')}</button>
        </form>
        ) : null}
      </aside>
    </div>
  );
}
