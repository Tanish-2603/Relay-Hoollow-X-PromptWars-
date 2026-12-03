import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import { BarSeries, Donut, HBar, RiskBar } from '../components/charts.jsx';
import { EmptyState, Skeleton, Stat } from '../components/ui.jsx';

export default function Insights() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api('/api/analytics')
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    return (
      <div className="page">
        <div className="notice notice-danger"><Icon name="alert" size={16} /><span>{error}</span></div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        <Skeleton lines={3} />
        <div style={{ height: 22 }} />
        <div className="grid grid-4"><Skeleton lines={2} /><Skeleton lines={2} /><Skeleton lines={2} /><Skeleton lines={2} /></div>
      </div>
    );
  }

  const { totals, byDay, byRisk, topRules, engine, byChannel } = data;

  if (!totals.cases) {
    return (
      <div className="page fade-in">
        <div className="page-head">
          <div>
            <p className="eyebrow">Insights</p>
            <h1 className="page-title">Proof, once there is something to measure.</h1>
          </div>
        </div>
        <div className="card">
          <EmptyState
            title="No analysed cases yet"
            body="Run one intake and this page fills with grounding rate, risk mix, safety catches and the rules that fired."
            action={<Link to="/app/new" className="btn btn-primary btn-sm">Analyse a sample note</Link>}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <p className="eyebrow">Insights</p>
          <h1 className="page-title">What the safety layer caught.</h1>
          <p className="page-sub">
            Numbers come from your own cases. Times saved is an explicit estimate (18 minutes of retelling per
            handoff), not a measured clinical outcome.
          </p>
        </div>
        <div className="page-actions">
          <span className="chip chip-live"><span className="dot" /> {engine.mode === 'demo' ? 'Offline engine' : engine.model}</span>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat label="Cases analysed" value={totals.cases} note={`${totals.escalated} engine overrides`} icon="file" />
        <Stat label="Safety catches" value={totals.safetyCatches} note="Critical or high findings" tone="alert" icon="shield" />
        <Stat label="Grounded claims" value={`${Math.round(totals.verifiedRate * 100)}%`} note="Quote matched to source" tone="good" icon="quote" />
        <Stat label="Actions completed" value={totals.actionsCompleted} note={`${totals.actionsPending} still waiting`} icon="check" />
      </div>

      <div className="case-grid">
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <div><h2>Intake volume</h2><p>Last 14 days. Red bars contain an emergency.</p></div>
              <span className="tiny dim">avg {totals.avgLatency} ms</span>
            </div>
            <BarSeries data={byDay} height={160} />
          </section>

          <section className="card">
            <div className="card-header">
              <div><h2>Rules that fired</h2><p>Deterministic findings, ranked by frequency.</p></div>
              <Icon name="shield" size={18} className="dim" />
            </div>
            <HBar rows={topRules} />
          </section>

          <section className="card">
            <div className="card-header">
              <div><h2>Where cases come from</h2><p>Channel mix across your intakes.</p></div>
            </div>
            <div className="grid grid-3" style={{ gap: 10 }}>
              {(byChannel.length ? byChannel : [{ channel: 'text', count: 0 }]).map((row) => (
                <div className="card card-tight" key={row.channel} style={{ background: '#fbfaf6' }}>
                  <span className="meta">{row.channel}</span>
                  <div className="stat-value" style={{ fontSize: 26 }}>{row.count}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-header"><div><h2>Grounding rate</h2><p>Share of claims matched to a source quote.</p></div></div>
            <div style={{ display: 'grid', placeItems: 'center', padding: '6px 0 10px' }}>
              <Donut value={totals.verifiedRate} label="grounded" size={132} />
            </div>
            <p className="tiny dim" style={{ textAlign: 'center' }}>
              {totals.needsReview} case{totals.needsReview === 1 ? '' : 's'} have at least one quarantined claim.
            </p>
          </section>

          <section className="card">
            <div className="card-header"><div><h2>Risk mix</h2><p>Final decision, after the rules.</p></div></div>
            <RiskBar rows={byRisk} />
          </section>

          <section className="card">
            <div className="card-header"><div><h2>Time not spent retelling</h2><p>Explicit estimate, not a clinical claim.</p></div></div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span className="stat-value" style={{ marginTop: 0 }}>{totals.minutesSaved}</span>
              <span className="dim tiny">minutes</span>
            </div>
            <p className="tiny dim" style={{ marginTop: 6 }}>
              {totals.cases} handoffs × 18 minutes. Replace with your own measured baseline before making an
              outcome claim.
            </p>
          </section>

          <div className="notice">
            <Icon name="lock" size={15} />
            <span>Analytics are scoped to your account. Admin aggregates exist only for accounts with the admin role.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
