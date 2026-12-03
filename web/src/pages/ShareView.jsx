import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDate } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import { CopyButton, Logo, RiskBadge, Skeleton } from '../components/ui.jsx';

export default function ShareView() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    api(`/api/share/${token}`)
      .then((res) => alive && setData(res.share))
      .catch((err) => alive && setError(err));
    return () => {
      alive = false;
    };
  }, [token]);

  return (
    <div className="share-page">
      <div className="share-sheet">
        <div className="share-top no-print">
          <Link to="/"><Logo /></Link>
          <div className="row" style={{ gap: 8 }}>
            {data ? <CopyButton value={data.case.packet} className="btn btn-ghost btn-sm" children="Copy handoff" /> : null}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()} disabled={!data}>
              <Icon name="download" size={14} /> Print / save PDF
            </button>
          </div>
        </div>

        {error ? (
          <div className="share-body" style={{ textAlign: 'center', padding: '60px 30px' }}>
            <div className="empty-icon" style={{ margin: '0 auto 14px' }}>
              <Icon name={error.status === 410 ? 'clock' : 'alert'} size={22} />
            </div>
            <h1 className="serif" style={{ fontSize: 28 }}>
              {error.status === 410 ? 'This handoff link has expired.' : 'This link is not available.'}
            </h1>
            <p className="dim" style={{ marginTop: 8, fontSize: 14 }}>
              {error.status === 410
                ? 'Relay share links expire after 72 hours, or sooner if the owner revokes them. Ask the owner for a fresh link.'
                : error.message}
            </p>
            <Link to="/" className="btn btn-ghost" style={{ marginTop: 20 }}>Return to Relay</Link>
          </div>
        ) : !data ? (
          <div className="share-body"><Skeleton lines={8} /></div>
        ) : (
          <>
            <div className="share-body">
              <div className="row-wrap" style={{ marginBottom: 12 }}>
                <RiskBadge level={data.case.riskLevel} escalated={data.case.escalated} />
                <span className="expiry"><Icon name="clock" size={12} /> Link expires {formatDate(data.expiresAt, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <span className="chip">Read-only</span>
              </div>
              <h1>{data.case.title}</h1>
              <p className="tiny dim">
                Prepared by Relay · {formatDate(data.case.createdAt, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                {data.case.engine === 'llm' ? `model ${data.case.model}` : 'offline extractor'} ·{' '}
                {Math.round((data.case.confidence || 0) * 100)}% of claims matched to source
              </p>

              <div className={`banner banner-${data.case.riskLevel} share-banner`}>
                <span className="banner-icon"><Icon name="shield" size={18} /></span>
                <div>
                  <h3>{data.case.riskLevel === 'emergency' ? 'Emergency assessment needed' : data.case.riskLevel === 'urgent' ? 'Same-day review' : 'Follow-up plan'}</h3>
                  <p>{data.case.decisionReason}</p>
                </div>
              </div>

              <h3 style={{ marginTop: 22, fontSize: 15 }}>Summary</h3>
              <p style={{ marginTop: 6, fontSize: 14, lineHeight: 1.65, color: 'var(--ink-soft)' }}>{data.case.summary}</p>

              <h3 style={{ marginTop: 24, fontSize: 15 }}>Handoff packet</h3>
              <p className="tiny dim" style={{ marginTop: 4, marginBottom: 10 }}>
                Everything below is generated from the owner’s note. The raw note is not included in this link.
              </p>
              <pre className="packet">{data.case.packet}</pre>

              {data.case.questions?.length ? (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ fontSize: 15 }}>Questions to ask</h3>
                  <ol style={{ display: 'grid', gap: 7, marginTop: 8, paddingLeft: 18, fontSize: 13.5, color: 'var(--ink-soft)', listStyle: 'decimal' }}>
                    {data.case.questions.map((q) => <li key={q}>{q}</li>)}
                  </ol>
                </div>
              ) : null}
            </div>
            <div className="share-foot">
              <span>Relay organises what was provided and flags known risks. Not a diagnosis. Verify every entry.</span>
              <span className="no-print">Owner can revoke this link at any time.</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
