import { RecordTable as Table, ActionDialog } from '../components/Workspace';
import { Status } from '../components/ui';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Vendor = { id: string; code: string; name: string; status: string; criticality: string };

export function VendorsPage() {
  const { t, locale, status } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [token, setToken] = useState('');
  const list = useQuery({ queryKey: ['vendors'], queryFn: () => api<Vendor[]>('/vendors') });
  const create = useMutation({
    mutationFn: (body: { code: string; name: string; criticality: string }) =>
      api('/vendors', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['vendors'] }),
    onError: setError,
  });
  const invite = useMutation({
    mutationFn: (id: string) =>
      api<{ token: string }>(`/vendors/${id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ expiresAt: new Date(Date.now() + 86400000).toISOString() }),
      }),
    onSuccess: (data) => setToken(data.token),
    onError: setError,
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingVendors')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div className="workspace register-workspace">
      <PageHeader
        title={t('vendors')}
        scope={t('vendorsScope')}
        actions={
          <>
            {access.can('vendor.manage') ? (
              <ActionDialog title={t('newVendor')} mutation={create}>
                <form
                  className="task-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    create.mutate({
                      code: String(form.get('code') ?? ''),
                      name: String(form.get('name') ?? ''),
                      criticality: String(form.get('criticality')),
                    });
                  }}
                >
                  <FormField id="vendorCode" label={t('code')}>
                    <input id="vendorCode" className="field" name="code" required />
                  </FormField>
                  <FormField id="vendorName" label={t('name')}>
                    <input id="vendorName" className="field" name="name" required />
                  </FormField>
                  <FormField id="criticality" label={locale === 'fa' ? 'میزان اهمیت' : 'Criticality'}>
                    <select className="field" id="criticality" name="criticality" required defaultValue="">
                      <option value="" disabled>
                        —
                      </option>
                      {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => (
                        <option key={value} value={value}>
                          {status(value)}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <button className="btn-primary" type="submit">
                    {t('saveVendor')}
                  </button>
                </form>
              </ActionDialog>
            ) : null}
          </>
        }
      />
      <ErrorText error={error} />
      {token ? (
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(token);
              setToken('');
              invite.reset();
            } catch (err) {
              setError(err);
            }
          }}
        >
          {locale === 'fa' ? 'کپی کد دعوت' : 'Copy invitation code'}
        </button>
      ) : null}

      <Table headers={[t('code'), t('name'), locale === 'fa' ? 'میزان اهمیت' : 'Criticality', t('status'), '']}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.code}</td>
            <td>{item.name}</td>
            <td>
              <Status value={item.criticality} />
            </td>
            <td>
              <Status value={item.status} />
            </td>
            <td>
              {item.status !== 'OFFBOARDED' && access.can('vendor.manage') ? (
                <button type="button" onClick={() => invite.mutate(item.id)}>
                  {t('inviteSupplier')}
                </button>
              ) : null}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
