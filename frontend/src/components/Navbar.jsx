import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api, authStorage, homePathFor, isOwnerUser } from '../api/client';

/**
 * The app's side navigation.
 *
 * On wide screens it is a column on the left of every signed-in page. Below
 * 1024px it folds into a top bar whose menu opens over the page (App.css).
 * Owner-only links are hidden for other roles; the routes still guard them.
 */

// Line icons, drawn on a 24px grid with the stroke set by <Icon>.
const ICON_PATHS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  reports: (
    <>
      <path d="M3 21h18" />
      <path d="M7 17v-6" />
      <path d="M12 17V6" />
      <path d="M17 17v-3" />
    </>
  ),
  audit: (
    <>
      <path d="M3 12a9 9 0 1 0 2.6-6.4" />
      <path d="M3 4v4h4" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  ai: (
    <>
      <path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z" />
      <path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  sales: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9.5 8h5" />
      <path d="M9.5 12h5" />
    </>
  ),
  products: (
    <>
      <path d="M21 8l-9-5-9 5 9 5z" />
      <path d="M3 8v8l9 5 9-5V8" />
      <path d="M12 13v8" />
    </>
  ),
  customers: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18 14.8c1.8.6 3 2.4 3.5 5.2" />
    </>
  ),
  suppliers: (
    <>
      <path d="M3 5h11v10H3z" />
      <path d="M14 8h4l3 3v4h-7" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const SECTIONS = [
  {
    label: 'Overview',
    ownerOnly: true,
    links: [
      { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
      { to: '/reports', label: 'Reports', icon: 'reports' },
      { to: '/audit', label: 'Audit Log', icon: 'audit' },
    ],
  },
  {
    label: 'Counter',
    links: [
      { to: '/ai', label: 'AI Entry', icon: 'ai' },
      { to: '/sales', label: 'Sales', icon: 'sales' },
    ],
  },
  {
    label: 'Records',
    links: [
      { to: '/products', label: 'Products', icon: 'products' },
      { to: '/customers', label: 'Customers', icon: 'customers' },
      { to: '/suppliers', label: 'Suppliers', icon: 'suppliers' },
    ],
  },
];

/** "Md Abdullah Azaz" -> "MA"; a single word gives one letter. */
function initialsOf(name) {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authStorage.getUser();
  const isOwner = isOwnerUser(user);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(
    () => document.documentElement.getAttribute('data-theme') || 'light'
  );

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('hishabi_theme', next);
    } catch {
      // Private mode can block storage; the theme still applies for this visit.
    }
    setTheme(next);
  };

  // The small-screen menu closes when the page changes or on Escape.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleLogout = () => {
    api.logout();
    navigate('/login');
  };

  const displayName = user?.full_name || user?.username || 'Signed in';
  const roleName = user?.role?.name || user?.role_name || 'no role';

  return (
    <aside className={`sidebar${menuOpen ? ' is-open' : ''}`}>
      <div className="sidebar-top">
        <NavLink to={homePathFor(user)} className="brand">
          <img src="/logo.svg" alt="" className="brand-mark" width="36" height="36" />
          <span className="brand-text">
            <span className="brand-name">Hishabi</span>
            <span className="brand-tag" lang="bn">দোকানের হিসাব</span>
          </span>
        </NavLink>
        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="sidebar-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
      </div>

      <div className="sidebar-body" id="sidebar-menu">
        <nav className="sidebar-nav" aria-label="Main">
          {SECTIONS.filter((section) => isOwner || !section.ownerOnly).map((section) => (
            <div className="nav-section" key={section.label}>
              <div className="nav-section-label">{section.label}</div>
              {section.links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Icon name={link.icon} />
                  <span>{link.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          <span className="avatar" aria-hidden="true">
            {initialsOf(displayName)}
          </span>
          <div className="user-meta">
            <div className="user-name" title={displayName}>
              {displayName}
            </div>
            <div className="user-role">{roleName}</div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-icon"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button type="button" onClick={handleLogout} className="btn-icon" title="Log out" aria-label="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </div>
    </aside>
  );
}
