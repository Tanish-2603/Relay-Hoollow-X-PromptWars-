import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, relativeTime } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Icon } from '../components/Icons.jsx';
import { EmptyState, Skeleton, Stat } from '../components/ui.jsx';

export default function Admin() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api('/api/admin')
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  if (user?.role !== 'admin') {
    return (
      <div className="page">
        <EmptyState
          icon="lock"
          title="Admins only"
          body="This area is protected server-side. Your role does not include operations access."
          action={<Link to="/app" className="btn btn-ghost">Back to my workspace</Link>}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="notice notice-danger"><Icon name="alert" size={16} /><span>{error}</span></div>
      </div>
    );
  }

  if (!data) {
    return <div className="page"><Skeleton lines={6} /></div>;
  }

  const { totals, users, audit, injections, security, engine } = data;

  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <p className="eyebrow">Trust &amp; safety</p>
          <h1 className="page-title">Operations.</h1>
          <p className="page-sub">
            Aggregate only. Opening another person’s note is not possible from here — this view is for system
            health and security events.
          </p>
        </div>
        <div className="page-actions">
          <span className="chip chip-live"><span className="dot" /> {engine.mode === 'demo' ? 'Offline engine' : engine.mode}</span>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat label="Accounts" value={users.length} note={`${users.filter((u) => u.role === 'admin').length} admin`} icon="user" />
        <Stat label="Cases" value={totals.cases} note={`${totals.escalated} overrides`} icon="file" />
        <Stat label="Safety catches" value={totals.catches} note="Critical + high" tone="alert" icon="shield" />
        <Stat label="Live share links" value={totals.activeShares} note={`${totals.actionsDone} actions done`} icon="share" />
      </div>

      <div className="case-grid">
        <div className="stack">
          <section className="panel">
            <div className="panel-head"><h3>Accounts</h3><span className="tiny dim">No clinical content shown</span></div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data">
                <thead>
                  <tr><th>Account</th><th>Role</th><th>Cases</th><th>Sessions</th><th>Last seen</th></tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong style={{ fontWeight: 600 }}>{u.name}</strong>
                        <div className="tiny dim">{u.email}</div>
                      </td>
                      <td><span className="chip" style={{ height: 22, fontSize: 11, textTransform: 'capitalize' }}>{u.role}</span></td>
                      <td>{u.cases}</td>
                      <td>{u.activeSessions}</td>
                      <td className="tiny dim">{u.lastLoginAt ? relativeTime(u.lastLoginAt) : 'never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Audit trail</h3><span className="tiny dim">Newest first · append-only</span></div>
            <div className="log-list">
              {audit.map((row) => (
                <div className="log-row" key={row.id}>
                  <span className="event">{row.event}</span>
                  <span className="meta-cell">
                    {row.email || 'system'}
                    {row.meta?.risk ? ` · ${row.meta.risk}` : ''}
                    {row.meta?.engine ? ` · ${row.meta.engine}` : ''}
                    {row.meta?.kind ? ` · ${row.meta.kind}` : ''}
                  </span>
                  <span className="time">{relativeTime(row.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-header"><div><h2>Prompt-injection attempts</h2><p>Neutralised before analysis.</p></div><Icon name="lock" size={17} className="dim" /></div>
            {injections.length === 0 ? (
              <p className="tiny dim">None recorded.</p>
            ) : (
              <div className="stack-sm">
                {injections.map((item) => (
                  <div key={item.id} style={{ paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                    <div style={{ fontSize: 13, fontWeight: 550 }}>{item.title}</div>
                    <div className="tiny dim">{item.email} · {formatDate(item.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header"><div><h2>Security events</h2><p>Rate limits and blocked attempts.</p></div></div>
            {security.events.length === 0 ? (
              <p className="tiny dim">Nothing in the current window.</p>
            ) : (
              <div className="stack-sm">
                {security.events.map((event, i) => (
                  <div key={`${event.created_at}-${i}`} className="row-between">
                    <div>
                      <div className="mono" style={{ fontSize: 11.5 }}>{event.event}</div>
                      <div className="tiny dim">{event.ip || '—'}</div>
                    </div>
                    <span className="tiny dim">{relativeTime(event.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="kv" style={{ marginTop: 14 }}>
              <div className="kv-row"><span className="k">Rate-limit scopes active</span><span className="v">{security.rateLimits.activeBuckets}</span></div>
              <div className="kv-row"><span className="k">Server uptime</span><span className="v">{Math.round(data.uptimeSeconds / 60)} min</span></div>
            </div>
          </section>

          <section className="card">
            <div className="card-header"><div><h2>Data handling</h2><p>What is stored, and what is not.</p></div></div>
            <ul className="stack-sm tiny dim" style={{ lineHeight: 1.6 }}>
              <li>• Source notes and extracted claims are stored per account, scoped by user id.</li>
              <li>• Uploaded images are forwarded to the model and never written to disk or the database.</li>
              <li>• Share links are 72-hour, read-only and exclude the raw note.</li>
              <li>• Audit entries record events, not note contents.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
