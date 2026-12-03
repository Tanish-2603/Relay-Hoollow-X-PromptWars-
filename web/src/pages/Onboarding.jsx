import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import { Field, Logo, Spinner } from '../components/ui.jsx';

const ROLES = [
  ['patient', 'Patient', 'I’m organising my own care', 'user'],
  ['caregiver', 'Caregiver', 'I look after a family member or client', 'shield'],
  ['clinician', 'Clinician', 'I receive handoffs and review them', 'building'],
];

const LANGUAGES = ['English', 'Arabic', 'Urdu', 'Spanish', 'Hindi', 'French', 'Portuguese', 'Polish', 'Bengali', 'Other'];

export default function Onboarding() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState(user?.role || 'caregiver');
  const [locale, setLocale] = useState(user?.locale || 'English');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user?.onboarded) return <Navigate to="/app" replace />;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/auth/onboarding', { method: 'POST', body: { role, locale } });
      setUser(data.user);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} style={{ minHeight: '100vh', background: 'var(--paper)' }}>
      <div className="wrap" style={{ maxWidth: 680, padding: '34px 24px 70px' }}>
        <Logo />
        <div style={{ marginTop: 40 }}>
          <p className="eyebrow">One-time setup</p>
          <h1 className="serif" style={{ fontSize: 40, letterSpacing: '-0.025em', marginBottom: 10 }}>
            Who is this workspace for?
          </h1>
          <p className="dim" style={{ fontSize: 15, maxWidth: 520 }}>
            This shapes the language Relay uses, which actions it proposes first, and the emergency number it
            includes. You can change it later in settings.
          </p>

          <div className="grid grid-3" style={{ marginTop: 28 }}>
            {ROLES.map(([value, label, hint, icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setRole(value)}
                aria-pressed={role === value}
                className="card card-tight"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: role === value ? 'var(--teal)' : 'var(--line)',
                  background: role === value ? 'var(--teal-soft)' : 'var(--surface)',
                }}
              >
                <span className="feature-icon" style={{ marginBottom: 12, width: 32, height: 32 }}>
                  <Icon name={icon} size={16} />
                </span>
                <strong style={{ display: 'block', fontSize: 14 }}>{label}</strong>
                <span className="tiny dim" style={{ display: 'block', marginTop: 4, lineHeight: 1.45 }}>{hint}</span>
              </button>
            ))}
          </div>

          <div className="card" style={{ marginTop: 20 }}>
            <Field label="Primary language" htmlFor="locale" hint="Relay keeps the original wording and won’t silently translate clinical values.">
              <select id="locale" className="select" value={locale} onChange={(e) => setLocale(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </Field>
            <div className="notice" style={{ marginTop: 16 }}>
              <Icon name="shield" size={16} />
              <span>
                Your notes are stored in this workspace only. Relay never sends your data to a third party except
                the configured model endpoint, and images are not written to disk.
              </span>
            </div>
            {error ? (
              <div className="notice notice-danger" style={{ marginTop: 14 }} role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            ) : null}
            <button type="button" className="btn btn-primary btn-lg btn-block" style={{ marginTop: 18 }} onClick={submit} disabled={busy}>
              {busy ? <><Spinner size={15} /> Setting up…</> : <>Open my workspace <Icon name="arrowRight" size={16} /></>}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
