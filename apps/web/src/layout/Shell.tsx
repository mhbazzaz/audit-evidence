import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, logout } from '../lib/api';
import { PAGE_PERMISSION } from '../lib/access';
import { useAccess } from '../lib/useAccess';
import { useI18n } from '../i18n/I18nProvider';
import { LanguageSwitch } from '../components/LanguageSwitch';
import {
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
    ['/evidence', t('evidence'), IconEvidence],
    ['/documents', t('documents'), IconDocuments],
    ['/controls', t('controls'), IconControls],
    ['/standards', t('standards'), IconStandards],
    ['/compliance', t('compliance'), IconCompliance],
    ['/findings', t('findings'), IconFindings],
    ['/assistant', t('assistant'), IconAssistant],
    ['/reports', t('reports'), IconReports],
    ['/admin', t('administration'), IconAdmin],
  ] as const;
  const visibleNav = access.ready ? nav.filter(([to]) => access.can(PAGE_PERMISSION[to])) : [];
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      api<Array<{ id: string; title: string; body: string; href: string | null; status: string; createdAt: string }>>(
        '/notifications',
      ),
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
      if (event.key === 'Escape') setNavOpen(false);
    }
    function onResize() {
      setIsMobile(window.innerWidth <= 960);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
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
      {navOpen ? <button type="button" className="nav-backdrop" aria-label={t('closeMenu')} onClick={() => setNavOpen(false)} /> : null}
      <aside className={`app-nav${navOpen ? ' open' : ''}`} aria-hidden={!menuOpen}>
        <div className="brand-lockup">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="3" y="3" width="26" height="26" rx="8" fill="var(--action)" />
            <path d="M10 16.5 14 20.5 22.5 11.5" fill="none" stroke="var(--action-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="brand-org">{access.me.data?.organization.name ?? t('demoBank')}</p>
            <h1 className="brand-title">{t('brandTitle')}</h1>
          </div>
        </div>
        <nav className="mt-6 flex flex-col gap-1" aria-label={t('primaryNav')}>
          {visibleNav.map(([to, label, Icon]) => (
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
        </nav>
      </aside>
      <div className="app-main">
        <header className="app-top">
          <button type="button" className="btn nav-toggle" aria-expanded={menuOpen} onClick={toggleNav}>
            {menuOpen ? t('closeMenu') : t('menu')}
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
                  name="q"
                  placeholder={t('searchPlaceholder')}
                  className="field w-full"
                />
              </div>
            </form>
          ) : (
            <div className="toolbar-search" />
          )}
          <div className="toolbar-actions">
          <button type="button" className="btn" onClick={() => setDark((v) => !v)}>
            {dark ? t('lightMode') : t('darkMode')}
          </button>
          <LanguageSwitch />
          <div className="relative">
            <button type="button" className="btn" onClick={() => setNoticesOpen((value) => !value)}>
              {t('notifications')}{unread > 0 ? ` (${unread})` : ''}
            </button>
            {noticesOpen ? (
              <div className="notice-pop">
                {(notices.data?.length ?? 0) === 0 ? <p className="text-[var(--muted)]">{t('noNotifications')}</p> : null}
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
          <span className="user-chip">{access.me.data?.displayName ?? t('signedIn')}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            {t('signOut')}
          </button>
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
