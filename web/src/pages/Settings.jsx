import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { api, formatDate } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import { Field, Spinner, useToast } from '../components/ui.jsx';

export default function Settings() {
  const { user, logout } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const loadSessions = () => {
    api('/api/auth/sessions')
      .then((data) => setSessions(data.sessions))
      .catch(() => setSessions([]));
  };

  useEffect(loadSessions, []);

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwBusy(true);
    try {
      await api('/api/auth/password', { method: 'POST', body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      push('Password changed. Other sessions were signed out.', 'success');
      loadSessions();
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="page fade-in" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <div>
          <p className="eyebrow">Account</p>
          <h1 className="page-title">Settings &amp; security.</h1>
          <p className="page-sub">Your data, your sessions, your exit.</p>
        </div>
      </div>

      <div className="stack">
        <section className="card">
          <div className="card-header">
            <div><h2>Profile</h2><p>Used to shape language and the emergency number.</p></div>
          </div>
          <div className="grid grid-2">
            <div className="kv">
              <div className="kv-row"><span className="k">Name</span><span className="v">{user?.name}</span></div>
              <div className="kv-row"><span className="k">Email</span><span className="v">{user?.email}</span></div>
            </div>
            <div className="kv">
              <div className="kv-row"><span className="k">Role</span><span className="v" style={{ textTransform: 'capitalize' }}>{user?.role}</span></div>
              <div className="kv-row"><span className="k">Language</span><span className="v">{user?.locale}</span></div>
            </div>
          </div>
          <p className="tiny dim" style={{ marginTop: 14 }}>
            Role changes are validated server-side. A patient cannot read another account’s case by editing a URL.
          </p>
        </section>

        <section className="card">
          <div className="card-header">
            <div><h2>Active sessions</h2><p>Each sign-in creates a server-side session you can revoke.</p></div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                try {
                  await api('/api/auth/sessions', { method: 'DELETE' });
                  push('All other sessions were revoked.');
                  loadSessions();
                } catch (err) {
                  push(err.message, 'error');
                }
              }}
            >
              Revoke others
            </button>
          </div>
          {!sessions ? (
            <p className="tiny dim">Loading sessions…</p>
          ) : sessions.length === 0 ? (
            <p className="tiny dim">No active sessions found.</p>
          ) : (
            <div className="stack-sm">
              {sessions.map((s) => (
                <div key={`${s.createdAt}-${s.device}`} className="row-between" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 550 }}>
                      {s.device.slice(0, 60)} {s.current ? <span className="chip chip-verified" style={{ height: 20, marginLeft: 6, fontSize: 10 }}>this device</span> : null}
                    </div>
                    <div className="tiny dim">Started {formatDate(s.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                  </div>
                  <span className="tiny dim">Ends {formatDate(s.expiresAt, { timeStyle: 'short', dateStyle: 'medium' })}</span>
                </div>
              ))}
            </div>
          )}
          <p className="tiny dim" style={{ marginTop: 12 }}>
            Tokens live in httpOnly cookies and are checked against this table on every request, so revocation is
            immediate rather than eventual.
          </p>
        </section>

        <section className="card">
          <div className="card-header">
            <div><h2>Change password</h2><p>Requires your current password and signs out other devices.</p></div>
          </div>
          <form onSubmit={changePassword} className="grid grid-2" style={{ alignItems: 'end' }}>
            <Field label="Current password" htmlFor="cur-pw">
              <input
                id="cur-pw"
                className="input"
                type="password"
                autoComplete="current-password"
                value={pw.currentPassword}
                onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
                required
              />
            </Field>
            <Field label="New password" htmlFor="new-pw" hint="At least 10 characters, with a letter and a number.">
              <input
                id="new-pw"
                className="input"
                type="password"
                autoComplete="new-password"
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                required
              />
            </Field>
            {pwError ? (
              <div className="notice notice-danger" style={{ gridColumn: '1 / -1' }}>
                <Icon name="alert" size={16} /><span>{pwError}</span>
              </div>
            ) : null}
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                {pwBusy ? <><Spinner size={14} /> Updating…</> : 'Update password'}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div><h2>Leave</h2><p>Sign out of this device. Your cases stay in your account.</p></div>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
            >
              <Icon name="logout" size={15} /> Sign out
            </button>
          </div>
          <div className="notice" style={{ marginTop: 16 }}>
            <Icon name="shield" size={15} />
            <span>
              Security notes: bcrypt password hashing, login and analysis rate limits, CSRF double-submit tokens,
              same-origin checks, ownership checks on every case query and a strict content security policy in
              production.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
