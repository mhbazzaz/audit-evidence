import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, FormField, LoadingBlock, PageHeader, Table } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useAccess } from '../lib/useAccess';

type Vendor = { id: string; code: string; name: string; status: string; criticality: string };

export function VendorsPage() {
  const { t, locale } = useI18n();
  const access = useAccess();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [token, setToken] = useState('');
  const list = useQuery({ queryKey: ['vendors'], queryFn: () => api<Vendor[]>('/vendors') });
  const create = useMutation({
    mutationFn: (body: { code: string; name: string; criticality: string }) => api('/vendors', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['vendors'] }),
    onError: setError,
  });
  const invite = useMutation({
    mutationFn: (id: string) => api<{ token: string }>(`/vendors/${id}/invitations`, { method: 'POST', body: JSON.stringify({ expiresAt: new Date(Date.now() + 86400000).toISOString() }) }),
    onSuccess: (data) => setToken(data.token),
    onError: setError,
  });
  if (list.isLoading) return <LoadingBlock label={t('loadingVendors')} />;
  if (list.error) return <ErrorText error={list.error} />;
  return (
    <div>
      <PageHeader title={t('vendors')} scope={t('vendorsScope')} />
      <ErrorText error={error} />
      {token ? <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(token); setToken(''); invite.reset(); }
        catch (err) { setError(err); }
      }}>{locale === 'fa' ? 'کپی کد دعوت' : 'Copy invitation code'}</button> : null}
      {access.can('vendor.manage') ? (
        <form className="panel form-grid" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          create.mutate({ code: String(form.get('code') ?? ''), name: String(form.get('name') ?? ''), criticality: 'HIGH' });
        }}>
          <FormField id="vendorCode" label={t('code')}><input id="vendorCode" className="field" name="code" required /></FormField>
          <FormField id="vendorName" label={t('name')}><input id="vendorName" className="field" name="name" required /></FormField>
          <button type="submit">{t('saveVendor')}</button>
        </form>
      ) : null}
      <Table headers={[t('code'), t('name'), t('status'), '']}>
        {(list.data ?? []).map((item) => (
          <tr key={item.id}>
            <td>{item.code}</td>
            <td>{item.name}</td>
            <td>{item.status}</td>
            <td>{item.status !== 'OFFBOARDED' && access.can('vendor.manage') ? <button type="button" onClick={() => invite.mutate(item.id)}>{t('inviteSupplier')}</button> : null}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
