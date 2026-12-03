import React, { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { Logo } from './ui.jsx';
import { Icon as IconRaw } from './Icons.jsx';
import { api } from '../lib/api.js';

const NAV = [
  { to: '/app', label: 'Overview', icon: 'list', end: true },
  { to: '/app/new', label: 'New intake', icon: 'plus' },
  { to: '/app/cases', label: 'Case history', icon: 'file' },
  { to: '/app/insights', label: 'Insights', icon: 'chart' },
];

function EngineChip() {
  const [engine, setEngine] = useState(null);
  useEffect(() => {
    let alive = true;
    api('/api/health')
      .then((data) => alive && setEngine(data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!engine) return null;
  const live = engine.engine === 'gemini' || engine.engine === 'openai-compatible';
  return (
    <div className="engine-chip" title={live ? 'Model calls are live' : 'No model key configured — deterministic extractor in use'}>
      <IconRaw name={live ? 'spark' : 'shield'} size={14} />
      <span>
        {live ? 'Gemini' : 'Offline engine'} · <b>{live ? engine.model : 'grounded rules'}</b>
      </span>
    </div>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState(false);

  useEffect(() => setMenu(false), [location.pathname]);

  if (user && !user.onboarded && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  const initials = (user?.name || 'R')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const nav = (
    <>
      <div className="sidebar-brand">
        <Link to="/app" aria-label="Relay overview">
          <Logo />
        </Link>
      </div>
      <nav className="sidebar-nav" aria-label="Main">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <IconRaw name={item.icon} size={17} />
            {item.label}
          </NavLink>
        ))}
        {user?.role === 'admin' ? (
          <>
            <p className="nav-label">Operations</p>
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <IconRaw name="shield" size={17} />
              Trust &amp; safety
            </NavLink>
          </>
        ) : null}
        <p className="nav-label">Account</p>
        <NavLink to="/app/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <IconRaw name="settings" size={17} />
          Settings
        </NavLink>
      </nav>
      <div className="sidebar-foot">
        <EngineChip />
        <div className="user-card">
          <span className="avatar">{initials}</span>
          <span style={{ minWidth: 0 }}>
            <span className="name" style={{ display: 'block' }}>{user?.name}</span>
            <span className="role">{user?.role}</span>
          </span>
          <button
            type="button"
            className="icon-btn"
            style={{ marginLeft: 'auto' }}
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            <IconRaw name="logout" size={16} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="shell">
      <aside className="sidebar">{nav}</aside>
      <div className="shell-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label={menu ? 'Close menu' : 'Open menu'}
            aria-expanded={menu}
            aria-controls="mobile-nav"
            onClick={() => setMenu((v) => !v)}
          >
            <IconRaw name={menu ? 'x' : 'menu'} size={20} />
          </button>
          <Link to="/app">
            <Logo size="sm" />
          </Link>
          <div className="spacer" />
          <Link to="/app/new" className="btn btn-primary btn-sm">
            <IconRaw name="plus" size={15} /> New
          </Link>
        </header>
        {menu ? (
          <div
            id="mobile-nav"
            style={{
              borderBottom: '1px solid var(--line)',
              background: 'var(--surface)',
              padding: '10px 14px 16px',
              display: 'grid',
              gap: 3,
            }}
          >
            {[...NAV, { to: '/app/settings', label: 'Settings', icon: 'settings' }].map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <IconRaw name={item.icon} size={17} />
                {item.label}
              </NavLink>
            ))}
            {user?.role === 'admin' ? (
              <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <IconRaw name="shield" size={17} /> Trust &amp; safety
              </NavLink>
            ) : null}
            <button
              type="button"
              className="nav-link"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              style={{ background: 'none', border: 0, width: '100%', cursor: 'pointer' }}
            >
              <IconRaw name="logout" size={17} /> Sign out
            </button>
          </div>
        ) : null}
        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
