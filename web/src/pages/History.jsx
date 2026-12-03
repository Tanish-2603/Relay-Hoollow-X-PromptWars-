import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, relativeTime, RISK_LABEL } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import { ChannelTag, EmptyState, RiskBadge, Skeleton } from '../components/ui.jsx';

export default function History() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [risk, setRisk] = useState('all');
  const [limit, setLimit] = useState(20);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let alive = true;
    api(`/api/cases?limit=${limit}`)
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [limit]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.cases.filter((c) => {
      if (risk !== 'all' && c.riskLevel !== risk) return false;
      if (!q) return true;
      return `${c.title} ${c.summary}`.toLowerCase().includes(q);
    });
  }, [data, query, risk]);

  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <p className="eyebrow">History</p>
          <h1 className="page-title">Every handoff, in order.</h1>
          <p className="page-sub">Each row is a real analysis with its own grounding report and audit trail.</p>
        </div>
        <div className="page-actions">
          <Link to="/app/new" className="btn btn-primary">
            <Icon name="plus" size={16} /> New intake
          </Link>
        </div>
      </div>

      <div className="card card-tight" style={{ marginBottom: 16 }}>
        <div className="row-wrap">
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Icon name="search" size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--faint)' }} />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Search titles and summaries"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search cases"
            />
          </div>
          <select className="select" style={{ maxWidth: 190 }} value={risk} onChange={(e) => setRisk(e.target.value)} aria-label="Filter by risk">
            <option value="all">All risk levels</option>
            {Object.entries(RISK_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <span className="tiny dim" style={{ marginLeft: 'auto' }}>
            {data ? `${filtered.length} of ${data.total}` : '—'} cases
          </span>
        </div>
      </div>

      {error ? (
        <div className="notice notice-danger"><Icon name="alert" size={16} /><span>{error}</span></div>
      ) : !data ? (
        <div className="card"><Skeleton lines={6} /></div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="search"
            title={data.total ? 'Nothing matches that filter' : 'No cases yet'}
            body={data.total ? 'Try a different risk level or clear the search.' : 'Start with a sample note — a discharge summary, a voice memo, or a housing letter.'}
            action={<Link to="/app/new" className="btn btn-primary btn-sm">Open the intake studio</Link>}
          />
        </div>
      ) : (
        <div className="panel">
          <div className="case-list">
            {filtered.map((item) => (
              <Link to={`/app/cases/${item.id}`} key={item.id} className="case-row">
                <div style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 7, marginBottom: 3 }}>
                    <h3>{item.title}</h3>
                    {item.needsReview ? <span className="chip chip-warn" style={{ height: 20, fontSize: 10.5 }}>needs review</span> : null}
                    {item.escalated ? <span className="chip" style={{ height: 20, fontSize: 10.5 }}>engine override</span> : null}
                  </div>
                  <p className="excerpt">{item.summary}</p>
                  <div className="case-row-meta">
                    <ChannelTag channel={item.channel} />
                    <span className="dot-sep">·</span>
                    <span>{relativeTime(item.createdAt)}</span>
                    <span className="dot-sep">·</span>
                    <span>{item.engine === 'llm' ? 'Gemini' : 'offline'}</span>
                    <span className="dot-sep">·</span>
                    <span>{Math.round((item.confidence || 0) * 100)}% grounded</span>
                  </div>
                </div>
                <div className="case-row-right">
                  <RiskBadge level={item.riskLevel} escalated={item.escalated} size="sm" />
                  <Icon name="arrowRight" size={16} className="dim" />
                </div>
              </Link>
            ))}
          </div>
          {data.total > data.cases.length ? (
            <div style={{ padding: 14, borderTop: '1px solid var(--line)' }}>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                disabled={loadingMore}
                onClick={() => {
                  setLoadingMore(true);
                  setLimit((l) => l + 20);
                  setLoadingMore(false);
                }}
              >
                {loadingMore ? 'Loading…' : `Load more (${data.total - data.cases.length} remaining)`}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
