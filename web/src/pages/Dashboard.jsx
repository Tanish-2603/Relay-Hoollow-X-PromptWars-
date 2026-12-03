import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, relativeTime, RISK_LABEL } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Icon } from '../components/Icons.jsx';
import { BarSeries } from '../components/charts.jsx';
import { ChannelTag, EmptyState, RiskBadge, Skeleton, Stat, useToast } from '../components/ui.jsx';
import { SAMPLES } from '../lib/samples.js';

export default function Dashboard() {
  const { user } = useAuth();
  const { push } = useToast();
  const [cases, setCases] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [caseData, analytics] = await Promise.all([
          api('/api/cases?limit=5'),
          api('/api/analytics'),
        ]);
        if (!alive) return;
        setCases(caseData.cases);
        setStats(analytics);
      } catch (err) {
        if (alive) setError(err.message);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const spotlight = useMemo(() => cases?.find((c) => c.riskLevel === 'emergency') ?? cases?.[0], [cases]);
  const firstName = (user?.name || 'there').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const pending = stats?.totals?.actionsPending ?? 0;
  const verified = stats?.totals?.verifiedRate ?? 0;
  const byDay = stats?.byDay ?? [];

  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="page-title">{greeting}, {firstName}.</h1>
          <p className="page-sub">
            Bring the next messy note. Relay will extract it, ground every claim, run the safety rules and prepare
            the actions for your approval.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/new" className="btn btn-primary">
            <Icon name="plus" size={16} /> New intake
          </Link>
        </div>
      </div>

      {error ? (
        <div className="notice notice-danger" style={{ marginBottom: 18 }}>
          <Icon name="alert" size={16} />
          <span>{error} <button type="button" className="btn-link" onClick={() => window.location.reload()}>Reload</button></span>
        </div>
      ) : null}

      {spotlight ? (
        <div className={`banner banner-${spotlight.riskLevel}`} style={{ marginBottom: 20 }}>
          <span className="banner-icon"><Icon name={spotlight.riskLevel === 'emergency' ? 'alert' : 'shield'} size={18} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-wrap" style={{ marginBottom: 6 }}>
              <RiskBadge level={spotlight.riskLevel} escalated={spotlight.escalated} size="sm" />
              <span className="tiny" style={{ opacity: 0.75 }}>Highest priority · {relativeTime(spotlight.createdAt)}</span>
            </div>
            <h3>{spotlight.escalated ? 'Safety engine raised the urgency on this case' : 'Worth reviewing first'}</h3>
            <p>
              <strong>{spotlight.title}</strong> — {spotlight.summary}
            </p>
            <div className="banner-actions">
              <Link to={`/app/cases/${spotlight.id}`} className="btn btn-sm btn-ghost" style={{ background: 'rgba(255,255,255,0.7)' }}>
                Open the handoff <Icon name="arrowRight" size={14} />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat
          label="Cases handled"
          value={cases ? stats?.totals?.cases ?? 0 : '—'}
          note="Across all channels"
          icon="file"
        />
        <Stat
          label="Safety catches"
          value={stats ? stats.totals.safetyCatches : '—'}
          note="Critical or high findings"
          tone="alert"
          icon="shield"
        />
        <Stat
          label="Grounded claims"
          value={stats ? `${Math.round(verified * 100)}%` : '—'}
          note="Quote matched to source"
          tone="good"
          icon="quote"
        />
        <Stat
          label="Actions waiting"
          value={stats ? pending : '—'}
          note="Need your approval"
          icon="check"
        />
      </div>

      <div className="case-grid">
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h3>Recent intakes</h3>
              <Link to="/app/cases" className="btn-link tiny">
                All cases <Icon name="arrowRight" size={13} />
              </Link>
            </div>
            {!cases ? (
              <div className="panel-body"><Skeleton lines={4} /></div>
            ) : cases.length === 0 ? (
              <EmptyState
                title="No cases yet"
                body="Start with a sample note or paste your own. The first case takes about fifteen seconds."
                action={<Link to="/app/new" className="btn btn-primary btn-sm">Create the first intake</Link>}
              />
            ) : (
              <div className="case-list">
                {cases.map((item) => (
                  <Link to={`/app/cases/${item.id}`} key={item.id} className="case-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 8, marginBottom: 2 }}>
                        <h3>{item.title}</h3>
                        {item.needsReview ? <span className="chip chip-warn" style={{ height: 20, fontSize: 10.5 }}>review</span> : null}
                      </div>
                      <p className="excerpt">{item.summary}</p>
                      <div className="case-row-meta">
                        <ChannelTag channel={item.channel} />
                        <span className="dot-sep">·</span>
                        <span>{relativeTime(item.createdAt)}</span>
                        <span className="dot-sep">·</span>
                        <span>{item.latencyMs ? `${item.latencyMs} ms` : '—'}</span>
                      </div>
                    </div>
                    <div className="case-row-right">
                      <RiskBadge level={item.riskLevel} escalated={item.escalated} size="sm" />
                      <Icon name="arrowRight" size={16} className="dim" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2>Cases, last 14 days</h2>
                <p>Red bars are emergencies. One bar per day.</p>
              </div>
              <Link to="/app/insights" className="btn-link tiny">Insights <Icon name="arrowRight" size={13} /></Link>
            </div>
            {stats ? <BarSeries data={byDay} /> : <Skeleton lines={3} />}
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-header">
              <div>
                <h2>Start from a real mess</h2>
                <p>Fictional notes shaped like the real thing.</p>
              </div>
            </div>
            <div className="stack-sm">
              {SAMPLES.slice(0, 3).map((sample) => (
                <Link key={sample.id} to={`/app/new?sample=${sample.id}`} className="case-row" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                  <div>
                    <h3 style={{ fontSize: 13.5 }}>{sample.label}</h3>
                    <p className="excerpt" style={{ fontSize: 12 }}>{sample.text.slice(0, 96)}…</p>
                  </div>
                  <Icon name="arrowRight" size={15} className="dim" />
                </Link>
              ))}
            </div>
            <Link to="/app/new" className="btn btn-ghost btn-block btn-sm" style={{ marginTop: 14 }}>
              Use my own note
            </Link>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2>How this case was decided</h2>
                <p>Two systems, one decision.</p>
              </div>
              <Icon name="shield" size={18} className="dim" />
            </div>
            <div className="pipeline-steps">
              <div className="pipeline-step" style={{ padding: '9px 0' }}>
                <span className="num">1</span>
                <div>
                  <h4>Gemini reads</h4>
                  <p>Language → strict schema. No advice.</p>
                </div>
              </div>
              <div className="pipeline-step" style={{ padding: '9px 0' }}>
                <span className="num">2</span>
                <div>
                  <h4>Relay grounds</h4>
                  <p>Each quote re-checked against the note.</p>
                </div>
              </div>
              <div className="pipeline-step" style={{ padding: '9px 0' }}>
                <span className="num">3</span>
                <div>
                  <h4>Rules decide</h4>
                  <p>{stats?.engine?.mode === 'demo' ? 'Deterministic engine, no key needed.' : `Model: ${stats?.engine?.model}`}</p>
                </div>
              </div>
            </div>
            <div className="notice" style={{ marginTop: 14 }}>
              <Icon name="alert" size={15} />
              <span>
                Relay is decision support. It never prescribes or calls services on your behalf — it prepares the
                action and waits for you.
              </span>
            </div>
          </section>

          {stats?.topRules?.length ? (
            <section className="card">
              <div className="card-header">
                <div><h2>Rules that fired</h2><p>Across your cases.</p></div>
              </div>
              <ul className="hbars">
                {stats.topRules.slice(0, 3).map((rule) => (
                  <li key={rule.ruleId}>
                    <span className="hbar-label">{rule.title}</span>
                    <span className="hbar-track">
                      <span className="hbar-fill" style={{ width: `${Math.min(100, rule.count * 34)}%` }} />
                    </span>
                    <span className="hbar-value">{rule.count}</span>
                  </li>
                ))}
              </ul>
              <div className="meta" style={{ marginTop: 14 }}>{RISK_LABEL[spotlight?.riskLevel] || 'No rule'}</div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
