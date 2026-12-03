import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import { Logo, Spinner } from './components/ui.jsx';
import AppShell from './components/AppShell.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Signup } from './pages/Auth.jsx';
import Onboarding from './pages/Onboarding.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NewCase from './pages/NewCase.jsx';
import CaseDetail from './pages/CaseDetail.jsx';
import History from './pages/History.jsx';
import Insights from './pages/Insights.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';
import ShareView from './pages/ShareView.jsx';
import NotFound from './pages/NotFound.jsx';

function FullPageLoader() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', gap: 14 }}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 14, color: 'var(--muted)' }}>
        <Logo size="lg" />
        <span style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Spinner size={14} /> Opening your workspace
        </span>
      </div>
    </div>
  );
}

function Protected({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname, reason: 'signin' }} />;
  return children;
}

const TITLES = {
  '/': 'Relay — messy input, verified action',
  '/login': 'Sign in · Relay',
  '/signup': 'Create an account · Relay',
  '/onboarding': 'Set up your workspace · Relay',
  '/app': 'Overview · Relay',
  '/app/new': 'New intake · Relay',
  '/app/cases': 'Case history · Relay',
  '/app/insights': 'Insights · Relay',
  '/app/settings': 'Settings · Relay',
  '/admin': 'Trust & safety · Relay',
};

/** Each route gets a distinct document title, so history and screen readers can tell pages apart. */
function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/app/cases/')) document.title = 'Case handoff · Relay';
    else if (pathname.startsWith('/share/')) document.title = 'Shared handoff · Relay';
    else document.title = TITLES[pathname] || 'Relay — messy input, verified action';
  }, [pathname]);
}

export default function App() {
  useDocumentTitle();
  const { pathname } = useLocation();
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <ErrorBoundary resetKey={pathname}>
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/share/:token" element={<ShareView />} />
      <Route
        path="/onboarding"
        element={
          <Protected>
            <Onboarding />
          </Protected>
        }
      />
      <Route
        element={
          <Protected>
            <AppShell />
          </Protected>
        }
      >
        <Route path="/app" element={<Dashboard />} />
        <Route path="/app/new" element={<NewCase />} />
        <Route path="/app/cases" element={<History />} />
        <Route path="/app/cases/:id" element={<CaseDetail />} />
        <Route path="/app/insights" element={<Insights />} />
        <Route path="/app/settings" element={<Settings />} />
        <Route path="/admin" element={<Admin />} />
      </Route>
      <Route path="*" element={<NotFound />} />
      </Routes>
      </ErrorBoundary>
    </>
  );
}
