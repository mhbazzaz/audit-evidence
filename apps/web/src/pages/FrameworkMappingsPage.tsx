import { RecordTable as Table, Summary, Views } from '../components/Workspace';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, LoadingBlock, PageHeader, Pagination, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Mapping = {
  id: string;
  strength: string;
  status: string;
  applicability: string;
  commonControl: { code: string; title: string };
  targetControl: { code: string };
  targetStandard: { code: string; version: string };
};
type Coverage = {
  applicable: number;
  nativeCovered: number;
  inheritedCovered: number;
  covered: number;
  missing: number;
  formula: string;
  rows: Array<{
    code: string;
    standard: string;
    nativeCovered: boolean;
    inheritedCovered: boolean;
    covered: boolean;
    partialOnly: boolean;
  }>;
};
type Reuse = { evidenceId: string; title: string; frameworkCount: number; reused: boolean };
type Fixture = { code: string; version: string; name: string; provenance: string };

export function FrameworkMappingsPage() {
  const { status, t, formatNumber } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [view, setView] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const matrix = useQuery({
    queryKey: ['framework-mappings', page],
    queryFn: () => api<Paged<Mapping>>(listPath('/framework-mappings', { page, pageSize: LIST_PAGE_SIZE })),
    enabled: view === 1,
  });
  const coverage = useQuery({
    queryKey: ['mapped-coverage'],
    queryFn: () => api<Coverage>('/framework-mappings/coverage'),
    enabled: view === 0,
  });
  const reuse = useQuery({
    queryKey: ['evidence-reuse'],
    queryFn: () => api<Reuse[]>('/framework-mappings/reuse'),
    enabled: view === 2,
  });
  const fixtures = useQuery({
    queryKey: ['framework-fixtures'],
    queryFn: () => api<Fixture[]>('/framework-imports/fixtures'),
    enabled: view === 3,
  });
  const preview = useMutation({
    mutationFn: (fixture: Fixture) =>
      api('/framework-imports/preview', {
        method: 'POST',
        body: JSON.stringify({ fixtureCode: fixture.code, fixtureVersion: fixture.version }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['framework-imports'] }),
    onError: setError,
  });
  const imports = useQuery({
    queryKey: ['framework-imports'],
    queryFn: () =>
      api<Paged<{ id: string; code: string; version: string; status: string; provenance: string }>>(
        '/framework-imports?pageSize=10',
      ),
    enabled: view === 3,
  });
  const advance = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      api(`/framework-imports/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['framework-imports'] });
      void client.invalidateQueries({ queryKey: ['standards'] });
    },
    onError: setError,
  });

  if (
    (view === 0 && coverage.isLoading) ||
    (view === 1 && matrix.isLoading) ||
    (view === 2 && reuse.isLoading) ||
    (view === 3 && (fixtures.isLoading || imports.isLoading))
  ) {
    return <LoadingBlock label={t('loadingMappings')} />;
  }
  if (matrix.error || coverage.error || reuse.error || fixtures.error || imports.error) {
    return <ErrorText error={matrix.error || coverage.error || reuse.error || fixtures.error || imports.error} />;
  }
  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('frameworkMappings')} scope={t('frameworkMappingsScope')} />
      <ErrorText error={error} />
      <ErrorText error={coverage.error} />
      <Views
        active={view}
        onActive={setView}
        sections={[
          {
            title: t('coveredControls'),
            content: (
              <>
                {coverage.data ? (
                  <>
                    <p className="formula">{coverage.data.formula}</p>
                    <Summary
                      items={[
                        [t('coveredControls'), `${formatNumber(coverage.data.covered)} / ${formatNumber(coverage.data.applicable)}`],
                        [t('nativeCoverage'), coverage.data.nativeCovered],
                        [t('inheritedCoverage'), coverage.data.inheritedCovered],
                        [t('missing'), coverage.data.missing],
                      ]}
                    />
                    <Table
                      headers={[
                        t('controls'),
                        t('standards'),
                        t('nativeCoverage'),
                        t('inheritedCoverage'),
                        t('status'),
                      ]}
                    >
                      {coverage.data.rows.map((row) => (
                        <tr key={`${row.standard}-${row.code}`}>
                          <td>{row.code}</td>
                          <td>{row.standard}</td>
                          <td>{row.nativeCovered ? t('yes') : t('no')}</td>
                          <td>{row.inheritedCovered ? t('yes') : t('no')}</td>
                          <td>{row.partialOnly ? t('partialGap') : row.covered ? t('covered') : t('missing')}</td>
                        </tr>
                      ))}
                    </Table>
                  </>
                ) : null}
              </>
            ),
          },
          {
            title: t('mappingMatrix'),
            content: (
              <>
                {!matrix.data?.items.length ? (
                  <Empty title={t('noRecords')} />
                ) : (
                  <Table
                    headers={[
                      t('commonControls'),
                      t('standards'),
                      t('controls'),
                      t('mappingStrength'),
                      t('status'),
                    ]}
                  >
                    {matrix.data.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.commonControl.code}</td>
                        <td>
                          {item.targetStandard.code} {item.targetStandard.version}
                        </td>
                        <td>{item.targetControl.code}</td>
                        <td>{status(item.strength.toUpperCase())}</td>
                        <td>
                          <Status value={item.status} />
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
                <Pagination
                  page={matrix.data?.page ?? 1}
                  pageCount={matrix.data?.pageCount ?? 1}
                  total={matrix.data?.total ?? 0}
                  onPage={setPage}
                />
              </>
            ),
          },
          {
            title: t('evidenceReuse'),
            content: (
              <>
                <Table headers={[t('title'), t('frameworkMappings'), t('reused')]}>
                  {(reuse.data ?? []).map((item) => (
                    <tr key={item.evidenceId}>
                      <td>{item.title}</td>
                      <td className="tabular">{formatNumber(item.frameworkCount)}</td>
                      <td>{item.reused ? t('yes') : t('no')}</td>
                    </tr>
                  ))}
                </Table>
              </>
            ),
          },
          {
            title: t('frameworkImport'),
            content: (
              <>
                <Table headers={[t('code'), t('name'), t('provenance'), '']}>
                  {(fixtures.data ?? []).map((item) => (
                    <tr key={`${item.code}-${item.version}`}>
                      <td>
                        {item.code} {item.version}
                      </td>
                      <td>{item.name}</td>
                      <td>{item.provenance}</td>
                      <td>
                        {access.can('control.manage') ? (
                          <button type="button" onClick={() => preview.mutate(item)}>
                            {t('previewImport')}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </Table>
                <Table headers={[t('code'), t('status'), '']}>
                  {(imports.data?.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.code} {item.version}
                      </td>
                      <td>
                        <Status value={item.status} />
                      </td>
                      <td>
                        {access.can('control.manage') && item.status === 'PREVIEW' ? (
                          <button
                            type="button"
                            onClick={() => advance.mutate({ id: item.id, action: 'validate' })}
                          >
                            {t('validateImport')}
                          </button>
                        ) : null}
                        {access.can('control.manage') && item.status === 'VALIDATED' ? (
                          <button type="button" onClick={() => advance.mutate({ id: item.id, action: 'approve' })}>
                            {t('approveImport')}
                          </button>
                        ) : null}
                        {access.can('control.manage') && item.status === 'APPROVED' ? (
                          <button
                            type="button"
                            onClick={() => advance.mutate({ id: item.id, action: 'activate' })}
                          >
                            {t('activateImport')}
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
    </div>
  );
}
