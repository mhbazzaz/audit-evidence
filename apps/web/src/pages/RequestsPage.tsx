import { RecordTable as Table } from '../components/Workspace';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, LoadingBlock, PageHeader, Status } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useState } from 'react';
import { Pagination } from '../components/ui';

type RequestRow = {
  id: string;
  evidenceNeeded: string;
  status: string;
  overdue: boolean;
  dueDate: string;
  audit: { name: string };
  control: { code: string };
};

export function RequestsPage() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['requests', page],
    queryFn: () => api<Paged<RequestRow>>(listPath('/audit-requests', { page, pageSize: LIST_PAGE_SIZE })),
  });
  if (query.isLoading) return <LoadingBlock label={t('loadingRequests')} />;
  if (query.error) return <ErrorText error={query.error} />;
  const data = query.data!;
  return (
    <div className="workspace register-workspace">
      <PageHeader title={t('requests')} scope={t('requestsScope')} />
      {!data.items.length ? (
        <Empty title={t('noRecords')} />
      ) : (
        <Table headers={[t('requests'), t('controls'), t('status'), t('dueDate'), t('overdueFlag')]}>
          {data.items.map((item) => (
            <tr key={item.id} className="border-b border-[var(--rule)]">
              <td>
                <Link to={`/requests/${item.id}`}>{item.evidenceNeeded}</Link>
                <small>{item.audit.name}</small>
              </td>
              <td>{item.control.code}</td>
              <td>
                <Status value={item.status} />
              </td>
              <td>{formatDate(item.dueDate)}</td>
              <td>{item.overdue ? <Status value="OVERDUE" /> : '—'}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination page={data.page} pageCount={data.pageCount} total={data.total} onPage={setPage} />
    </div>
  );
}
