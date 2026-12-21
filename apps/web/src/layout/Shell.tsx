import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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
  const client = useQueryClient();
  const { t } = useI18n();
  const access = useAccess();
  const [dark, setDark] = useState(() => localStorage.getItem('aem.theme') === 'dark');
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(() => localStorage.getItem('aem.nav') === 'closed');
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 960);
  const nav = [
    ['/', t('dashboard'), IconDashboard],
    ['/audits', t('audits'), IconAudits],
    ['/requests', t('requests'), IconAudits],
    ['/evidence', t('evidence'), IconEvidence],
    ['/documents', t('documents'), IconDocuments],
    ['/controls', t('controls'), IconControls],
    ['/common-controls', t('commonControls'), IconControls],
    ['/framework-mappings', t('frameworkMappings'), IconStandards],
    ['/standards', t('standards'), IconStandards],
    ['/compliance', t('compliance'), IconCompliance],
    ['/findings', t('findings'), IconFindings],
    ['/connectors', t('connectors'), IconAdmin],
    ['/control-tests', t('controlTests'), IconCompliance],
    ['/risks', t('risks'), IconFindings],
    ['/workflows', t('workflows'), IconAudits],
    ['/planning', t('planning'), IconAudits],
    ['/integrity', t('integrity'), IconEvidence],
    ['/gap-analysis', t('gapAnalysis'), IconAssistant],
    ['/regulatory', t('regulatory'), IconStandards],
    ['/vendors', t('vendors'), IconAdmin],
    ['/benchmarks', t('benchmarks'), IconCompliance],
    ['/assistant', t('assistant'), IconAssistant],
    ['/reports', t('reports'), IconReports],
    ['/organization', t('organization'), IconAdmin],
    ['/operations', t('operations'), IconAdmin],
    ['/admin', t('administration'), IconAdmin],
  ] as const;
  const groups = [
    { label: t('workspaceGroup'), items: nav.slice(0, 5) },
    { label: t('governanceGroup'), items: nav.slice(5, 21) },
    { label: t('toolsGroup'), items: nav.slice(21) },
  ];
  const displayName = access.me.data?.displayName ?? t('signedIn');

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
        <nav className="mt-6 flex flex-col gap-1" aria-label={t('primaryNav')}>
          {groups.map(({ label: heading, items }) => {
            const links = items.filter(([to]) => access.ready && access.can(PAGE_PERMISSION[to]));
            if (!links.length) return null;
            return (
              <div key={heading} className="nav-section">
                <p>{heading}</p>
                {links.map(([to, label, Icon]) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                    onClick={() => setNavOpen(false)}
                  >
                    <Icon />
                    {label}
                  </NavLink>
                ))}
              </div>
            );
          })}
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
          <button
            type="button"
            className="tool nav-toggle"
            aria-label={menuOpen ? t('closeMenu') : t('menu')}
            aria-expanded={menuOpen}
            onClick={toggleNav}
          >
            <ToolIcon name="menu" />
          </button>
          {access.can('search.read') ? (
            <form
              className="toolbar-search"
              onSubmit={(event) => {
                event.preventDefault();
                const q = new FormData(event.currentTarget).get('q');
                setNavOpen(false);
                navigate(`/search?q=${encodeURIComponent(String(q ?? ''))}`);
              }}
            >
              <label className="sr-only" htmlFor="global-search">
                {t('searchEvidence')}
              </label>
              <div className="search-field">
                <IconSearch />
                <input
                  id="global-search"
                  type="search"
                  aria-keyshortcuts="Control+k Meta+k"
                  name="q"
                  placeholder={t('searchPlaceholder')}
                  className="field w-full"
                />
                <kbd dir="ltr">Ctrl K</kbd>
              </div>
            </form>
          ) : (
            <div className="toolbar-search" />
          )}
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
                {unread > 0 && <b>{unread}</b>}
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
