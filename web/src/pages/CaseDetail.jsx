import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, formatDate, relativeTime } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import {
  ChannelTag, CopyButton, EmptyState, Modal, RiskBadge, Skeleton, useToast,
} from '../components/ui.jsx';
import RiskBanner from '../components/case/RiskBanner.jsx';
import CaseNotices from '../components/case/CaseNotices.jsx';
import CaseSummary from '../components/case/CaseSummary.jsx';
import SafetyFindings from '../components/case/SafetyFindings.jsx';
import ExtractedClaims from '../components/case/ExtractedClaims.jsx';
import CaseActions from '../components/case/CaseActions.jsx';
import Provenance from '../components/case/Provenance.jsx';
import SourceView from '../components/case/SourceView.jsx';

/**
 * A single case: what was said, what the rules found, what Relay proposes and
 * the evidence for every claim. The page owns data loading and mutations; the
 * panels below it are presentational.
 */
export default function CaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { push } = useToast();

  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [extras, setExtras] = useState({});
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [share, setShare] = useState(null);

  useEffect(() => {
    let alive = true;
    api(`/api/cases/${id}`)
      .then((data) => {
        if (!alive) return;
        setItem(data.case);
        if (data.case.share && !data.case.share.revoked_at) setShare(data.case.share);
        if (location.state?.flash) push('Analysis complete — every claim below is traceable to the source.', 'success');
      })
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const applyCase = (next) => {
    setItem(next);
    if (next.share && !next.share.revoked_at) setShare(next.share);
  };

  const runAction = async (action, verb) => {
    setBusyAction(`${action.id}:${verb}`);
    try {
      const data = await api(`/api/cases/${item.id}/actions/${action.id}/${verb}`, { method: 'POST' });
      applyCase(data.case);
      if (data.extra) setExtras((prev) => ({ ...prev, [action.id]: data.extra }));
      if (verb === 'approve') {
        push(
          action.kind === 'hold_medication'
            ? 'Stop note added to the handoff.'
            : 'Action prepared. You can share or print it now.',
          'success',
        );
        if (['handoff', 'share'].includes(action.kind)) setShareOpen(true);
      }
      if (verb === 'decline') push('Action declined and recorded in the audit trail.');
      if (verb === 'complete') push('Marked as done.', 'success');
    } catch (err) {
      push(err.message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const createShare = async () => {
    try {
      const data = await api(`/api/cases/${item.id}/share`, { method: 'POST' });
      setShare({ token: data.token, expires_at: data.expiresAt });
      setShareOpen(true);
    } catch (err) {
      push(err.message, 'error');
    }
  };

  const revokeShare = async () => {
    try {
      await api(`/api/cases/${item.id}/share`, { method: 'DELETE' });
      setShare(null);
      setShareOpen(false);
      push('Share link revoked. It stops working immediately.');
    } catch (err) {
      push(err.message, 'error');
    }
  };

  const removeCase = async () => {
    try {
      await api(`/api/cases/${item.id}`, { method: 'DELETE' });
      navigate('/app/cases', { replace: true });
    } catch (err) {
      push(err.message, 'error');
    }
  };

  if (error) {
    return (
      <div className="page">
        <EmptyState
          icon="alert"
          title="We couldn’t open that case"
          body={error}
          action={<Link to="/app/cases" className="btn btn-ghost">Back to case history</Link>}
        />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="page">
        <Skeleton lines={3} />
        <div style={{ height: 20 }} />
        <Skeleton lines={6} />
      </div>
    );
  }

  const sharePath = share ? `${window.location.origin}/share/${share.token}` : null;
  const emergencyAction = item.actions.find((action) => action.kind === 'emergency_call');
  const selectedEvidence = item.extractions.find((row) => row.id === selected)?.evidence;

  return (
    <div className="page fade-in">
      <div className="breadcrumb">
        <Link to="/app/cases">Case history</Link>
        <span>/</span>
        <span>{item.title}</span>
      </div>

      <div className="case-head">
        <div style={{ minWidth: 0 }}>
          <div className="row-wrap" style={{ marginBottom: 8 }}>
            <RiskBadge level={item.riskLevel} escalated={item.escalated} size="lg" />
            <ChannelTag channel={item.channel} />
            <span className="tiny dim">{formatDate(item.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</span>
            <span className="chip">{item.language?.toUpperCase() || 'EN'}</span>
            {item.needsReview ? (
              <span className="chip chip-warn"><Icon name="alert" size={12} /> Needs review</span>
            ) : null}
          </div>
          <h1>{item.title}</h1>
          <div className="case-head-meta">
            <span>Case {item.id.slice(0, 8)}</span>
            <span className="dot-sep">·</span>
            <span>{item.engine === 'llm' ? `Model: ${item.model}` : 'Relay offline extractor'}</span>
            <span className="dot-sep">·</span>
            <span>{item.latencyMs ? `${item.latencyMs} ms` : '—'}</span>
            <span className="dot-sep">·</span>
            <span>Updated {relativeTime(item.updatedAt)}</span>
          </div>
        </div>
        <div className="page-actions">
          <a className="btn btn-ghost btn-sm" href={`/api/cases/${item.id}/packet`}>
            <Icon name="download" size={15} /> Packet
          </a>
          <button type="button" className="btn btn-ghost btn-sm" onClick={createShare}>
            <Icon name="share" size={15} /> Share
          </button>
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => setDeleteOpen(true)}
            aria-label="Delete case"
          >
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>

      <RiskBanner
        item={item}
        emergencyAction={emergencyAction}
        onComplete={(action) => runAction(action, 'complete')}
        onCreateShare={createShare}
      />

      <CaseNotices item={item} />

      <div className="case-grid" style={{ marginTop: 20 }}>
        <div className="stack">
          <CaseSummary item={item} />

          <SafetyFindings findings={item.findings} />

          <section className="panel">
            <div className="panel-head">
              <h3>Extracted claims</h3>
              <span className="tiny dim">Verified against the source</span>
            </div>
            <ExtractedClaims extractions={item.extractions} selected={selected} onSelect={setSelected} />
          </section>
        </div>

        <div className="case-side">
          <CaseActions
            item={item}
            extras={extras}
            busyAction={busyAction}
            onAction={runAction}
            onOpenShare={() => setShareOpen(true)}
            onRevokeShare={revokeShare}
          />

          <Provenance item={item} />

          <section className="panel">
            <SourceView raw={item.rawInput} evidence={selectedEvidence} onClear={() => setSelected(null)} />
          </section>

          <p className="tiny dim" style={{ padding: '0 4px' }}>
            Relay is decision support, not a diagnosis. Verify every entry before clinical use.
          </p>
        </div>
      </div>

      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Read-only handoff link"
        footer={
          <>
            {sharePath ? <CopyButton value={sharePath} className="btn btn-ghost" /> : null}
            <a className="btn btn-primary" href={sharePath || '#'} target="_blank" rel="noreferrer">
              Open handoff <Icon name="external" size={14} />
            </a>
          </>
        }
      >
        {sharePath ? (
          <div className="stack">
            <p>
              Anyone with this link can read the verified summary, findings and questions. They cannot see your
              account, your other cases, or the raw note.
            </p>
            <div className="linkline">
              <Icon name="share" size={13} />
              <span>{sharePath}</span>
            </div>
            <div className="notice notice-warn">
              <Icon name="clock" size={15} />
              <span>
                Expires {formatDate(share.expires_at, { dateStyle: 'medium', timeStyle: 'short' })}. Revoking works
                instantly.
              </span>
            </div>
            <div>
              <button type="button" className="btn btn-danger btn-sm" onClick={revokeShare}>
                <Icon name="trash" size={13} /> Revoke this link
              </button>
            </div>
          </div>
        ) : (
          <p>Create a link first to see it here.</p>
        )}
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this case?"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(false)}>Keep it</button>
            <button type="button" className="btn btn-danger" onClick={removeCase}>Delete permanently</button>
          </>
        }
      >
        <p>
          This removes the note, the extracted claims, the findings and the audit entries attached to this case.
          Any share link stops working immediately. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
