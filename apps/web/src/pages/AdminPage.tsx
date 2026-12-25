import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ActivityPulse } from '../components/charts';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { ErrorText, PageHeader, Pagination, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export function AdminPage() {
  const { t, formatDateTime } = useI18n();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const users = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api<Array<{ id: string; displayName: string; email: string; roles: Array<{ role: { id: string; name: string } }> }>>('/admin/users'),
  });
  const roles = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => api<Array<{ id: string; name: string }>>('/admin/roles'),
  });
  const logs = useQuery({
    queryKey: ['admin-logs', page],
    queryFn: () =>
      api<Paged<{ id: string; action: string; resource: string; createdAt: string; actor: { displayName: string } | null }>>(
        listPath('/admin/audit-logs', { page, pageSize: LIST_PAGE_SIZE }),
      ),
  });
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<{ activityByDay: Array<{ date: string; count: number }> }>('/compliance/dashboard'),
  });
  const outbox = useQuery({
    queryKey: ['admin-outbox'],
    queryFn: () => api<Array<{ id: string; type: string; publishedAt: string | null; deadLetteredAt: string | null; createdAt: string }>>('/admin/outbox'),
  });
  const replay = useMutation({
    mutationFn: (id: string) => api(`/admin/outbox/${id}/replay`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-outbox'] }),
  });
  const reindex = useMutation({
    mutationFn: () => api<{ indexed?: number } | unknown>('/admin/reindex', { method: 'POST' }),
    onSuccess: () => setMessage(t('reindexStarted')),
  });
  const setRoles = useMutation({
    mutationFn: ({ userId, roleIds }: { userId: string; roleIds: string[] }) =>
      api(`/admin/users/${userId}/roles`, { method: 'PATCH', body: JSON.stringify({ roleIds }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  async function onRoles(event: FormEvent<HTMLFormElement>, userId: string) {
    event.preventDefault();
    const roleId = String(new FormData(event.currentTarget).get('roleId'));
    await setRoles.mutateAsync({ userId, roleIds: [roleId] });
  }

  const activity = dashboard.data?.activityByDay ?? [];

  return (
    <div className="register-workspace">
      <PageHeader
        title={t('administration')}
        scope={t('adminScope')}
        actions={
          <button className="btn-primary" type="button" onClick={() => reindex.mutate()} disabled={reindex.isPending}>
            {t('rebuildIndex')}
          </button>
        }
      />
      <ErrorText error={users.error || logs.error || reindex.error || setRoles.error} />
      {message ? <p className="mb-4">{message}</p> : null}
      {activity.length ? (
        <div className="mb-6">
          <ActivityPulse title={t('adminActivity')} scope={t('activity14')} points={activity} />
        </div>
      ) : null}
      <h3 className="section-title">{t('users')}</h3>
      {users.data ? (
        <Table headers={[t('name'), t('email'), t('roles'), t('assignRole')]}>
          {users.data.map((user) => (
            <tr key={user.id} className="border-b border-[var(--rule)]">
              <td>{user.displayName}</td>
              <td>{user.email}</td>
              <td>{user.roles.map((item) => item.role.name).join(', ')}</td>
              <td>
                <form className="inline-form" onSubmit={(event) => onRoles(event, user.id)}>
                  <select name="roleId" className="field" defaultValue={user.roles[0]?.role.id}>
                    {roles.data?.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn" type="submit">
                    {t('saveRole')}
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      ) : null}
      <h3 className="section-title mt-6">{t('auditLog')}</h3>
      {logs.data ? (
        <>
          <Table headers={[t('when'), t('actor'), t('action'), t('resource')]}>
            {logs.data.items.map((item) => (
              <tr key={item.id} className="border-b border-[var(--rule)]">
                <td className="tabular">{formatDateTime(item.createdAt)}</td>
                <td>{item.actor?.displayName ?? t('system')}</td>
                <td>{item.action}</td>
                <td>{item.resource}</td>
              </tr>
            ))}
          </Table>
          <Pagination page={logs.data.page} pageCount={logs.data.pageCount} total={logs.data.total} onPage={setPage} />
        </>
      ) : null}
      <h3 className="section-title mt-6">{t('outbox')}</h3>
      {outbox.data ? (
        <Table headers={[t('when'), t('action'), t('resource'), t('replay')]}>
          {outbox.data.map((item) => (
            <tr key={item.id} className="border-b border-[var(--rule)]">
              <td className="tabular">{formatDateTime(item.createdAt)}</td>
              <td>{item.type}</td>
              <td>{item.deadLetteredAt ? t('deadLetters') : item.publishedAt ? t('READY') : t('PROCESSING')}</td>
              <td>
                <button className="btn" type="button" onClick={() => replay.mutate(item.id)}>
                  {t('replay')}
                </button>
              </td>
            </tr>
          ))}
        </Table>
      ) : null}
    </div>
  );
}
