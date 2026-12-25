import {
  Inbox,
  Layers,
  Network,
  PlugZap,
  ListChecks,
  ShieldAlert,
  Workflow,
  CalendarRange,
  Fingerprint,
  ScanSearch,
  Scale,
  Building2,
  ChartNoAxesCombined,
  Users,
  Activity,
  ChevronDown,
  Search,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, logout } from '../lib/api';
import { PAGE_PERMISSION } from '../lib/access';
import { useAccess } from '../lib/useAccess';
import { useI18n } from '../i18n/I18nProvider';
import { LanguageSwitch } from '../components/LanguageSwitch';
import {
  AuditMark,
  ToolIcon,
  IconAdmin,
  IconAssistant,
  IconAudits,
  IconCompliance,
  IconControls,
  IconDashboard,
  IconDocuments,
  IconEvidence,
  IconFindings,
  IconReports,
  IconSearch,
  IconStandards,
} from '../components/icons';

export function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchInput = useRef<HTMLInputElement>(null);
  const onSearchPage = location.pathname === '/search';
  const submittedQuery = onSearchPage ? new URLSearchParams(location.search).get('q') ?? '' : '';
  useEffect(() => {
    if (searchInput.current) searchInput.current.value = submittedQuery;
  }, [submittedQuery, location.pathname]);
  const client = useQueryClient();
  const { t, locale, formatNumber } = useI18n();
  const [filter, setFilter] = useState('');
  const fa = locale === 'fa';
  const access = useAccess();
  const [dark, setDark] = useState(() => localStorage.getItem('aem.theme') === 'dark');
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(() => localStorage.getItem('aem.nav') === 'closed');
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 960);
  const nav = [
    ['/', t('dashboard'), IconDashboard],
    ['/audits', t('audits'), IconAudits],
    ['/requests', t('requests'), Inbox],
    ['/evidence', t('evidence'), IconEvidence],
    ['/documents', t('documents'), IconDocuments],
    ['/controls', t('controls'), IconControls],
    ['/common-controls', t('commonControls'), Layers],
    ['/framework-mappings', t('frameworkMappings'), Network],
    ['/standards', t('standards'), IconStandards],
    ['/compliance', t('compliance'), IconCompliance],
    ['/findings', t('findings'), IconFindings],
    ['/connectors', t('connectors'), PlugZap],
    ['/control-tests', t('controlTests'), ListChecks],
    ['/risks', t('risks'), ShieldAlert],
    ['/workflows', t('workflows'), Workflow],
    ['/planning', t('planning'), CalendarRange],
    ['/integrity', t('integrity'), Fingerprint],
    ['/gap-analysis', t('gapAnalysis'), ScanSearch],
    ['/regulatory', t('regulatory'), Scale],
    ['/vendors', t('vendors'), Building2],
    ['/benchmarks', t('benchmarks'), ChartNoAxesCombined],
    ['/assistant', t('assistant'), IconAssistant],
    ['/reports', t('reports'), IconReports],
    ['/organization', t('organization'), Users],
    ['/operations', t('operations'), Activity],
    ['/admin', t('administration'), IconAdmin],
  ] as const;
  const groups = [
    { label: t('workspaceGroup'), paths: ['/', '/audits', '/requests', '/evidence', '/documents'] },
    {
      label: fa ? 'کنترل‌ها و انطباق' : 'Controls & compliance',
      paths: [
        '/controls',
        '/common-controls',
        '/framework-mappings',
        '/standards',
        '/compliance',
        '/control-tests',
      ],
    },
    {
      label: fa ? 'ریسک و نظارت' : 'Risk & oversight',
      paths: ['/risks', '/findings', '/regulatory', '/vendors', '/integrity'],
    },
    { label: fa ? 'انجام ممیزی' : 'Audit delivery', paths: ['/planning', '/workflows', '/connectors'] },
    {
      label: fa ? 'تحلیل و گزارش' : 'Analysis & reports',
      paths: ['/reports', '/benchmarks', '/gap-analysis', '/assistant'],
    },
    { label: t('administration'), paths: ['/organization', '/operations', '/admin'] },
  ]
    .map((group) => ({
      ...group,
      items: group.paths.flatMap((path) =>
        nav.filter(
          ([to, label]) =>
            to === path &&
            access.ready &&
            access.can(PAGE_PERMISSION[to]) &&
            label.toLowerCase().includes(filter.trim().toLowerCase()),
        ),
      ),
    }))
    .filter((group) => group.items.length);
  const displayName = access.me.data?.displayName ?? t('signedIn');
  const currentPage =
    nav.find(([to]) => (to === '/' ? location.pathname === '/' : location.pathname === to || location.pathname.startsWith(`${to}/`)))?.[1] ??
    (location.pathname === '/search' ? t('searchEvidence') : t('dashboard'));

  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      api<
        Array<{ id: string; title: string; body: string; href: string | null; status: string; createdAt: string }>
      >('/notifications'),
  });
  const markRead = useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const unread = notices.data?.filter((item) => item.status !== 'READ').length ?? 0;
  const menuOpen = isMobile ? navOpen : !navCollapsed;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('aem.theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setNavOpen(false);
        setNoticesOpen(false);
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        const input = document.getElementById('global-search');
        if (input) {
          event.preventDefault();
          input.focus();
        }
      }
    }
    function outside(event: Event) {
      if (event.target instanceof Element && !event.target.closest('.notice-anchor')) setNoticesOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    function onResize() {
      setIsMobile(window.innerWidth <= 960);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  function toggleNav() {
    if (isMobile) {
      setNavOpen((value) => !value);
      return;
    }
    setNavCollapsed((value) => {
      localStorage.setItem('aem.nav', value ? 'open' : 'closed');
      return !value;
    });
  }

  return (
    <div className={`app-shell${navCollapsed ? ' nav-collapsed' : ''}${navOpen ? ' nav-open' : ''}`}>
      {navOpen ? (
        <button
          type="button"
          className="nav-backdrop"
          aria-label={t('closeMenu')}
          onClick={() => setNavOpen(false)}
        />
      ) : null}
      <aside className={`app-nav${navOpen ? ' open' : ''}`} aria-hidden={!menuOpen} inert={!menuOpen}>
        {isMobile && (
          <button className="tool close-drawer" aria-label={t('closeMenu')} onClick={toggleNav}>
            <ToolIcon name="close" />
          </button>
        )}
        <div className="brand-lockup">
          <AuditMark />
          <div>
            <p className="brand-org">{access.me.data?.organization.name ?? t('demoBank')}</p>
            <h1 className="brand-title">{t('brandTitle')}</h1>
          </div>
        </div>
        <label className="nav-filter">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label={t('primaryNav')}
            placeholder={fa ? 'جستجوی صفحه' : 'Find a page'}
          />
        </label>
        <nav className="menu-list" aria-label={t('primaryNav')}>
          {groups.map(({ label, items }) => (
            <details className="nav-section" key={label + String(Boolean(filter))} open>
              <summary>
                {label}
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              {items.map(([to, title, Icon]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                  onClick={() => {
                    setNavOpen(false);
                    setFilter('');
                  }}
                >
                  <Icon className="icon" aria-hidden="true" />
                  {title}
                </NavLink>
              ))}
            </details>
          ))}
          {filter && !groups.length && <p role="status">{t('noRecords')}</p>}
        </nav>
        <div className="account">
          <span aria-hidden="true">{displayName.trim().slice(0, 1)}</span>
          <div>
            {displayName}
            <small>{access.me.data?.email}</small>
          </div>
          <button
            type="button"
            className="tool"
            aria-label={t('signOut')}
            title={t('signOut')}
            onClick={() => {
              logout();
              client.clear();
              navigate('/login');
            }}
          >
            <ToolIcon name="exit" />
          </button>
        </div>
      </aside>
      <div className="app-main" inert={isMobile && navOpen}>
        <header className="app-top">
          <div className="top-lead">
          <button
            type="button"
            className="tool nav-toggle"
            aria-label={menuOpen ? t('closeMenu') : t('menu')}
            aria-expanded={menuOpen}
            onClick={toggleNav}
          >
            <ToolIcon name="menu" />
          </button>
          <nav className="crumbs" aria-label={t('breadcrumb')}>
            <NavLink to="/">{t('dashboard')}</NavLink>
            {location.pathname !== '/' ? (
              <>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{currentPage}</span>
              </>
            ) : (
              <span className="sr-only" aria-current="page">
                {t('dashboard')}
              </span>
            )}
          </nav>
          {access.can('search.read') ? (
            <form
              className="toolbar-search"
              onSubmit={(event) => {
                event.preventDefault();
                const q = searchInput.current?.value.trim();
                setNavOpen(false);
                navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
              }}
            >
              <label className="sr-only" htmlFor="global-search">
                {t('searchEvidence')}
              </label>
              <div className="search-field">
                <IconSearch />
                <input
                  id="global-search"
                  ref={searchInput}
                  defaultValue={submittedQuery}
                  onChange={event => {
                    if (onSearchPage && submittedQuery && !event.currentTarget.value.trim()) {
                      navigate('/search', { replace: true });
                    }
                  }}
                  type="search"
                  aria-keyshortcuts="Control+k Meta+k"
                  name="q"
                  placeholder={t('searchPlaceholder')}
                  className="field w-full"
                />
                <kbd><bdi dir="ltr">Ctrl K</bdi></kbd>
              </div>
            </form>
          ) : (
            <div className="toolbar-search" />
          )}
          </div>
          <div className="toolbar-actions">
            <button
              type="button"
              className="tool"
              title={dark ? t('lightMode') : t('darkMode')}
              onClick={() => setDark((v) => !v)}
            >
              <ToolIcon name={dark ? 'sun' : 'moon'} />
              <span className="sr-only">{dark ? t('lightMode') : t('darkMode')}</span>
            </button>
            <LanguageSwitch />
            <div className="relative notice-anchor">
              <button
                type="button"
                className="tool"
                aria-expanded={noticesOpen}
                title={t('notifications')}
                onClick={() => setNoticesOpen((value) => !value)}
              >
                <ToolIcon name="bell" />
                <span className="sr-only">{t('notifications')}</span>
                {unread > 0 && <b className="measured">{formatNumber(unread)}</b>}
              </button>
              {noticesOpen ? (
                <div className="notice-pop">
                  <h3>{t('notifications')}</h3>
                  {(notices.data?.length ?? 0) === 0 ? (
                    <p className="text-[var(--muted)]">{t('noNotifications')}</p>
                  ) : null}
                  <ul className="space-y-2">
                    {notices.data?.map((item) => (
                      <li key={item.id} className="border-b border-[var(--rule)] pb-2">
                        <p className="font-[500]">{item.title}</p>
                        <p className="text-[13px] text-[var(--muted)]">{item.body}</p>
                        <div className="mt-1 flex gap-2">
                          {item.href ? (
                            <button
                              type="button"
                              className="text-[13px]"
                              onClick={() => {
                                setNoticesOpen(false);
                                setNavOpen(false);
                                navigate(item.href!);
                              }}
                            >
                              {t('open')}
                            </button>
                          ) : null}
                          {item.status !== 'READ' ? (
                            <button type="button" className="text-[13px]" onClick={() => markRead.mutate(item.id)}>
                              {t('markRead')}
                            </button>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
            <div className="top-identity">
              <span className="avatar" aria-hidden="true">
                {displayName.trim().slice(0, 1)}
              </span>
              <span>
                <b>{displayName}</b>
                <small>{access.me.data?.organization.name ?? t('demoBank')}</small>
              </span>
            </div>
          </div>
        </header>
        <main className="app-content">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
