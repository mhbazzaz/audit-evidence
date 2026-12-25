import { RecordTable as Table, ActionDialog, Views } from '../components/Workspace';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

type Unit = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  _count: { members: number; children: number };
};
type Classification = { id: string; code: string; name: string; rank: number };
type Asset = { id: string; code: string; name: string; unit: { name: string } | null };

export function OrganizationPage() {
  const { t, formatNumber, formatPlain } = useI18n();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const units = useQuery({ queryKey: ['org-units'], queryFn: () => api<Unit[]>('/organization/units') });
  const classifications = useQuery({
    queryKey: ['org-classifications'],
    queryFn: () => api<Classification[]>('/organization/classifications'),
  });
  const assets = useQuery({ queryKey: ['org-assets'], queryFn: () => api<Asset[]>('/organization/assets') });
  const users = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api<Array<{ id: string; displayName: string }>>('/admin/users'),
  });
  const createUnit = useMutation({
    mutationFn: (body: { code: string; name: string; parentId?: string }) =>
      api('/organization/units', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['org-units'] }),
    onError: setError,
  });
  const addMember = useMutation({
    mutationFn: ({ unitId, userId }: { unitId: string; userId: string }) =>
      api(`/organization/units/${unitId}/members`, { method: 'POST', body: JSON.stringify({ userId }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['org-units'] }),
    onError: setError,
  });
  const createAsset = useMutation({
    mutationFn: (body: { code: string; name: string; unitId?: string }) =>
      api('/organization/assets', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['org-assets'] }),
    onError: setError,
  });

  async function onUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createUnit.mutate({
      code: String(data.get('code')),
      name: String(data.get('name')),
      parentId: String(data.get('parentId') || '') || undefined,
    });
  }

  async function onMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    addMember.mutate({ unitId: String(data.get('unitId')), userId: String(data.get('userId')) });
  }

  async function onAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createAsset.mutate({
      code: String(data.get('code')),
      name: String(data.get('name')),
      unitId: String(data.get('unitId') || '') || undefined,
    });
  }

  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('organization')} scope={t('organizationScope')} />
      <ErrorText error={error || units.error || classifications.error || assets.error} />
      <Views
        sections={[
          {
            title: t('units'),
            content: (
              <>
                {units.data ? (
                  <Table headers={[t('code'), t('name'), t('members'), t('parent')]}>
                    {units.data.map((unit) => (
                      <tr key={unit.id} className="border-b border-[var(--rule)]">
                        <td>{unit.code}</td>
                        <td>{unit.name}</td>
                        <td className="tabular">{formatNumber(unit._count.members)}</td>
                        <td>{units.data.find((item) => item.id === unit.parentId)?.name ?? '—'}</td>
                      </tr>
                    ))}
                  </Table>
                ) : null}
                <ActionDialog title={t('newUnit')} mutation={createUnit}>
                  <form className="task-form" onSubmit={onUnit}>
                    <FormField id="unitCode" label={t('code')}>
                      <input id="unitCode" className="field" name="code" required />
                    </FormField>
                    <FormField id="unitName" label={t('name')}>
                      <input id="unitName" className="field" name="name" required />
                    </FormField>
                    <FormField id="unitParent" label={t('parent')}>
                      <select id="unitParent" className="field" name="parentId" defaultValue="">
                        <option value="">{t('rootUnit')}</option>
                        {units.data?.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <button className="btn-primary" type="submit">
                      {t('saveUnit')}
                    </button>
                  </form>
                </ActionDialog>
                <ActionDialog title={t('addMember')} mutation={addMember} secondary>
                  <form className="task-form" onSubmit={onMember}>
                    <select aria-label={t('units')} className="field" name="unitId" required>
                      {units.data?.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                    </select>
                    <select aria-label={t('members')} className="field" name="userId" required>
                      {users.data?.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.displayName}
                        </option>
                      ))}
                    </select>
                    <button className="btn" type="submit">
                      {t('addMember')}
                    </button>
                  </form>
                </ActionDialog>
              </>
            ),
          },
          {
            title: t('classifications'),
            content: (
              <>
                {classifications.data ? (
                  <Table headers={[t('code'), t('name'), t('rank')]}>
                    {classifications.data.map((item) => (
                      <tr key={item.id} className="border-b border-[var(--rule)]">
                        <td>{item.code}</td>
                        <td>{item.name}</td>
                        <td className="tabular">{formatPlain(item.rank)}</td>
                      </tr>
                    ))}
                  </Table>
                ) : null}
              </>
            ),
          },
          {
            title: t('assets'),
            content: (
              <>
                {assets.data ? (
                  <Table headers={[t('code'), t('name'), t('units')]}>
                    {assets.data.map((item) => (
                      <tr key={item.id} className="border-b border-[var(--rule)]">
                        <td>{item.code}</td>
                        <td>{item.name}</td>
                        <td>{item.unit?.name ?? '—'}</td>
                      </tr>
                    ))}
                  </Table>
                ) : null}
                <ActionDialog title={t('newAsset')} mutation={createAsset}>
                  <form className="task-form" onSubmit={onAsset}>
                    <FormField id="assetCode" label={t('code')}>
                      <input id="assetCode" className="field" name="code" required />
                    </FormField>
                    <FormField id="assetName" label={t('name')}>
                      <input id="assetName" className="field" name="name" required />
                    </FormField>
                    <FormField id="assetUnit" label={t('units')}>
                      <select id="assetUnit" className="field" name="unitId" defaultValue="">
                        <option value="">{t('rootUnit')}</option>
                        {units.data?.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <button className="btn-primary" type="submit">
                      {t('saveAsset')}
                    </button>
                  </form>
                </ActionDialog>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
