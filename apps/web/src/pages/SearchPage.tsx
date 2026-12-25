import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { LIST_PAGE_SIZE, listPath, type Paged } from '../lib/list';
import { Empty, ErrorText, LoadingBlock, PageHeader, Pagination } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export function SearchPage() {
  const { t, locale, formatPlain } = useI18n();
  const [params] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const [page, setPage] = useState(1);
  const [pageQuery, setPageQuery] = useState(q);
  if (pageQuery !== q) {
    setPageQuery(q);
    setPage(1);
  }
  const query = useQuery({
    queryKey: ['search', q, page],
    queryFn: () =>
      api<Paged<{ documentTitle: string; content: string; page: number | null }>>(
        listPath('/search', { q, page, pageSize: LIST_PAGE_SIZE }),
      ),
  });
  return (
    <div className="register-workspace">
      <PageHeader title={t('search')} scope={q ? t('resultsFor', { q }) : locale === 'fa' ? 'همه متن‌های شواهد' : 'All evidence text'} />
      {query.isLoading && <LoadingBlock label={t('loadingPage')} />}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 ? <Empty title={q ? t('noSearch') : t('noRecords')} /> : null}
      <ul className="space-y-3">
        {query.data?.items.map((item, index) => (
          <li key={`${item.documentTitle}-${item.page ?? 'na'}-${index}-${item.content.slice(0, 48)}`} className="panel page-enter">
            <p className="font-[500]">
              {item.documentTitle}
              {item.page ? t('pageLabel', { page: formatPlain(item.page) }) : ''}
            </p>
            <p className="mt-1 text-[var(--muted)]">{item.content}</p>
          </li>
        ))}
      </ul>
      {query.data ? <Pagination page={query.data.page} pageCount={query.data.pageCount} total={query.data.total} onPage={setPage} /> : null}
    </div>
  );
}
