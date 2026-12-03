import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { Icon } from '../components/Icons.jsx';
import { Field, Logo, Spinner } from '../components/ui.jsx';

function AuthAside() {
  return (
    <aside className="auth-aside">
      <Logo tone="light" size="lg" />
      <div>
        <h1>From a garbled note to a handoff someone can act on.</h1>
        <p>
          Relay extracts only what is written, quotes it, checks it against deterministic safety rules, and
          prepares the next action for your approval.
        </p>
        <div className="auth-points">
          <div className="auth-point">
            <Icon name="quote" size={17} />
            <span>Every claim is grounded in your own words — unverifiable entries are visibly quarantined.</span>
          </div>
          <div className="auth-point">
            <Icon name="shield" size={17} />
            <span>A rule engine holds veto power over urgency. It can escalate the AI, never downgrade it.</span>
          </div>
          <div className="auth-point">
            <Icon name="lock" size={17} />
            <span>Session tokens are httpOnly and revocable. Share links expire and can be withdrawn.</span>
          </div>
        </div>
      </div>
      <p style={{ fontSize: 12, color: '#8fb3aa' }}>
        Prototype · not a medical device. In an emergency, call your local emergency number.
      </p>
    </aside>
  );
}

export function Login() {
  const { login, user, ready } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) navigate('/app', { replace: true });
  }, [ready, user, navigate]);

  useEffect(() => {
    if (params.get('demo') === '1') {
      setForm({ email: 'demo@relay.health', password: 'RelayDemo!2026' });
    }
  }, [params]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setFields({});
    setBusy(true);
    try {
      const account = await login(form.email.trim(), form.password);
      if (!account.onboarded) navigate('/onboarding', { replace: true });
      else navigate(location.state?.from && location.state.from !== '/login' ? location.state.from : '/app', { replace: true });
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <AuthAside />
      <main className="auth-main" id="main-content" tabIndex={-1}>
        <div className="auth-card">
          <Link to="/" style={{ display: 'inline-block' }} aria-label="Back to Relay home">
            <Logo />
          </Link>
          <h2>Welcome back.</h2>
          <p className="sub">Sign in to pick up the handoff you were building.</p>

          <form className="auth-form" onSubmit={submit} noValidate>
            {error ? (
              <div className="notice notice-danger" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            ) : null}
            <Field label="Email" htmlFor="login-email" error={fields.email}>
              <input
                id="login-email"
                className="input"
                type="email"
                autoComplete="email"
                autoFocus
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" htmlFor="login-password" error={fields.password}>
              <div className="pw-wrap">
                <input
                  id="login-password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Your password"
                  style={{ paddingRight: 46 }}
                />
                <button
                  type="button"
                  className="icon-btn pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <Icon name="eye" size={16} />
                </button>
              </div>
            </Field>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {busy ? <><Spinner size={15} /> Signing in…</> : 'Sign in'}
            </button>
          </form>

          <div className="demo-note">
            <strong>Demo account</strong>
            <br />
            demo@relay.health · RelayDemo!2026
            <br />
            <button
              type="button"
              className="btn-link"
              style={{ marginTop: 8, background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
              onClick={() => setForm({ email: 'demo@relay.health', password: 'RelayDemo!2026' })}
            >
              Fill these details <Icon name="arrowRight" size={13} />
            </button>
            <div style={{ marginTop: 8 }}>
              Prefer the view from operations? admin@relay.health · RelayAdmin!2026
            </div>
          </div>

          <p className="auth-foot">
            New here? <Link to="/signup">Create an account</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

const ROLES = [
  ['patient', 'Patient', 'My own notes'],
  ['caregiver', 'Caregiver', 'For someone I look after'],
  ['clinician', 'Clinician', 'Reviewing handoffs'],
];

export function Signup() {
  const { signup, user, ready } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [role, setRole] = useState('caregiver');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) navigate('/app', { replace: true });
  }, [ready, user, navigate]);

  const pwChecks = [
    [form.password.length >= 10, 'At least 10 characters'],
    [/[A-Za-z]/.test(form.password), 'One letter'],
    [/\d/.test(form.password), 'One number'],
  ];

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setFields({});
    setBusy(true);
    try {
      await signup({ ...form, name: form.name.trim(), email: form.email.trim(), role, locale: 'English' });
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <AuthAside />
      <main className="auth-main" id="main-content" tabIndex={-1}>
        <div className="auth-card">
          <Link to="/" style={{ display: 'inline-block' }} aria-label="Back to Relay home">
            <Logo />
          </Link>
          <h2>Start with one messy note.</h2>
          <p className="sub">No credit card, no integration, no PHI upload required. Use fictional data for the demo.</p>

          <form className="auth-form" onSubmit={submit} noValidate>
            {error ? (
              <div className="notice notice-danger" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            ) : null}
            <Field label="Name" htmlFor="su-name" error={fields.name}>
              <input
                id="su-name"
                className="input"
                autoComplete="name"
                required
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Amara Osei"
              />
            </Field>
            <Field label="Email" htmlFor="su-email" error={fields.email}>
              <input
                id="su-email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" htmlFor="su-password" error={fields.password} hint="Hashed with bcrypt. Never stored or logged in plain text.">
              <div className="pw-wrap">
                <input
                  id="su-password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="At least 10 characters"
                  style={{ paddingRight: 46 }}
                />
                <button
                  type="button"
                  className="icon-btn pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <Icon name="eye" size={16} />
                </button>
              </div>
              <div className="row-wrap" style={{ marginTop: 7, gap: 12 }}>
                {pwChecks.map(([ok, label]) => (
                  <span key={label} className="tiny" style={{ color: ok ? 'var(--teal)' : 'var(--faint)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <Icon name={ok ? 'check' : 'x'} size={12} /> {label}
                  </span>
                ))}
              </div>
            </Field>

            <div>
              <span className="field-label">I am using Relay as</span>
              <div className="role-grid" style={{ marginTop: 7 }}>
                {ROLES.map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    className={`role-opt ${role === value ? 'active' : ''}`}
                    onClick={() => setRole(value)}
                    aria-pressed={role === value}
                  >
                    <strong>{label}</strong>
                    <span>{hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="tiny dim" style={{ lineHeight: 1.6 }}>
              By creating an account you agree to use Relay for organisation, not diagnosis. In an emergency, call
              your local emergency number.
            </p>

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {busy ? <><Spinner size={15} /> Creating account…</> : 'Create account'}
            </button>
          </form>

          <p className="auth-foot">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
