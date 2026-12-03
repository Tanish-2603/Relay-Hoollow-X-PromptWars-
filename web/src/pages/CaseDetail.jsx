import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, formatDate, relativeTime } from '../lib/api.js';
import { Icon } from '../components/Icons.jsx';
import {
  ChannelTag, ConfidenceMeter, CopyButton, EmptyState, Modal, RiskBadge, Skeleton, useToast,
  VerifiedDot,
} from '../components/ui.jsx';

const GROUP_LABEL = {
  patient: 'Patient',
  guard: 'Do not take',
  allergy: 'Allergies',
  medication: 'Medications',
  condition: 'Conditions',
  symptom: 'Symptoms',
  vital: 'Vitals',
  social: 'Social needs',
  gap: 'Care gaps',
  red_flag: 'Red flags reported',
  document: 'Attachments',
};
const GROUP_ORDER = ['patient', 'guard', 'allergy', 'medication', 'condition', 'symptom', 'vital', 'social', 'gap', 'red_flag', 'document'];

function SourceView({ raw, evidence, onClear }) {
  const part = useMemo(() => {
    if (!evidence) return null;
    const index = raw.toLowerCase().indexOf(evidence.toLowerCase());
    if (index === -1) return null;
    return {
      before: raw.slice(0, index),
      hit: raw.slice(index, index + evidence.length),
      after: raw.slice(index + evidence.length),
    };
  }, [raw, evidence]);

  return (
    <>
      <div className="panel-head">
        <h3>Source note</h3>
        {evidence ? (
          <button type="button" className="btn-quiet btn btn-sm" onClick={onClear}>
            <Icon name="x" size={13} /> Clear highlight
          </button>
        ) : (
          <span className="tiny dim">Click a claim to trace it</span>
        )}
      </div>
      <pre className="source-note">
        {part ? (
          <>
            {part.before}
            <mark>{part.hit}</mark>
            {part.after}
          </>
        ) : (
          raw
        )}
      </pre>
      <p className="source-hint">
        {evidence && !part
          ? 'The stored quote uses slightly different wording from the transcript, so it cannot be highlighted. That mismatch is shown, not hidden.'
          : 'This is exactly what was supplied. Relay never rewrites the source.'}
      </p>
    </>
  );
}

function Finding({ finding }) {
  return (
    <div className="finding">
      <span className={`sev sev-${finding.severity}`}>{finding.severity}</span>
      <div>
        <h3>{finding.title}</h3>
        <p>{finding.detail}</p>
        <div className="rec">
          <Icon name="arrowRight" size={14} />
          <span>{finding.recommendedAction}</span>
        </div>
        <div className="rule-id">
          {finding.ruleId}
          {finding.evidence ? ` · “${finding.evidence.slice(0, 90)}${finding.evidence.length > 90 ? '…' : ''}”` : ''}
        </div>
      </div>
    </div>
  );
}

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

  const groups = useMemo(() => {
    if (!item) return [];
    const map = new Map();
    for (const row of item.extractions) {
      if (!map.has(row.kind)) map.set(row.kind, []);
      map.get(row.kind).push(row);
    }
    return GROUP_ORDER.filter((k) => map.has(k)).map((k) => [k, GROUP_LABEL[k] || k, map.get(k)]);
  }, [item]);

  const emergencyAction = item?.actions.find((a) => a.kind === 'emergency_call');

  const runAction = async (action, verb) => {
    setBusyAction(`${action.id}:${verb}`);
    try {
      const data = await api(`/api/cases/${item.id}/actions/${action.id}/${verb}`, { method: 'POST' });
      setItem(data.case);
      if (data.extra) setExtras((prev) => ({ ...prev, [action.id]: data.extra }));
      if (data.case.share && !data.case.share.revoked_at) setShare(data.case.share);
      if (verb === 'approve') {
        push(action.kind === 'hold_medication' ? 'Stop note added to the handoff.' : 'Action prepared. You can share or print it now.', 'success');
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
  const flash = item.injectionFlags?.length > 0;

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
            {item.needsReview ? <span className="chip chip-warn"><Icon name="alert" size={12} /> Needs review</span> : null}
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
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setDeleteOpen(true)} aria-label="Delete case">
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>

      {item.riskLevel === 'emergency' ? (
        <div className="banner banner-emergency fade-in" style={{ marginTop: 20 }}>
          <span className="banner-icon"><Icon name="alert" size={18} /></span>
          <div style={{ flex: 1 }}>
            <h3>This case needs a human now.</h3>
            <p>
              {item.decisionReason}
              {item.escalated ? ' The AI’s own read was less urgent — the deterministic engine overrode it.' : ''}
            </p>
            <div className="banner-actions">
              {emergencyAction?.payload?.tel ? (
                <a
                  className="btn btn-emergency btn-sm"
                  href={emergencyAction.payload.tel}
                  onClick={() => runAction(emergencyAction, 'complete')}
                >
                  <Icon name="phone" size={14} /> Call {emergencyAction.payload.number} now
                </a>
              ) : null}
              <button type="button" className="btn btn-ghost btn-sm" style={{ background: 'rgba(255,255,255,0.7)' }} onClick={createShare}>
                Create the handoff
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className={`banner banner-${item.riskLevel}`} style={{ marginTop: 20 }}>
          <span className="banner-icon"><Icon name="shield" size={18} /></span>
          <div>
            <h3>{item.riskLevel === 'urgent' ? 'Same-day review recommended' : item.riskLevel === 'review' ? 'Worth a clinician’s eyes' : 'Routine follow-up'}</h3>
            <p>{item.decisionReason}</p>
          </div>
        </div>
      )}

      {item.escalated ? (
        <div className="notice" style={{ marginTop: 12 }}>
          <Icon name="shield" size={16} />
          <span>
            <strong>Override recorded.</strong> AI intent <code className="mono">{item.aiIntent}</code> → final risk{' '}
            <strong>{item.riskLevel}</strong>. The rule that fired is named in “Why this risk level” and in the
            audit trail.
          </span>
        </div>
      ) : null}

      {item.error ? (
        <div className="notice notice-warn" style={{ marginTop: 12 }}>
          <Icon name="alert" size={16} /> <span>{item.error}</span>
        </div>
      ) : null}

      {flash ? (
        <div className="notice notice-danger" style={{ marginTop: 12 }}>
          <Icon name="lock" size={16} />
          <span>
            <strong>{item.injectionFlags.length} embedded instruction{item.injectionFlags.length > 1 ? 's' : ''} neutralised.</strong>{' '}
            The note tried to instruct the system ({item.injectionFlags.map((f) => f.code).join(', ')}). It was
            stripped before analysis and never executed. The clinical content was still extracted.
          </span>
        </div>
      ) : null}

      <div className="case-grid" style={{ marginTop: 20 }}>
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <div>
                <h2>What this says</h2>
                <p>Plain language, written from the extracted facts only.</p>
              </div>
              <Icon name="quote" size={18} className="dim" />
            </div>
            <p className="summary-text">{item.summary}</p>
            <div className="reason">
              <span className="meta">Why this risk level</span>
              {item.decisionReason}
            </div>
            {item.patient?.age ? (
              <div className="row-wrap" style={{ marginTop: 16 }}>
                <span className="chip">Age {item.patient.age}</span>
                {item.patient.sex && item.patient.sex !== 'unknown' ? <span className="chip">{item.patient.sex}</span> : null}
                {item.patient.pregnancy ? <span className="chip chip-warn">Pregnancy recorded</span> : null}
                <span className="chip chip-verified"><Icon name="check" size={12} /> {Math.round(item.confidence * 100)}% grounded</span>
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Safety findings</h3>
              <span className="chip" style={{ height: 22, fontSize: 11 }}>{item.findings.length} rule{item.findings.length === 1 ? '' : 's'}</span>
            </div>
            {item.findings.length === 0 ? (
              <div className="panel-body">
                <p className="dim tiny">
                  No safety rule fired on the supplied text. That is not reassurance — it means nothing in this
                  note matched a known rule.
                </p>
              </div>
            ) : (
              <div className="findings">
                {item.findings.map((f) => <Finding key={f.id} finding={f} />)}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Extracted claims</h3>
              <span className="tiny dim">Verified against the source</span>
            </div>
            {item.extractions.length === 0 ? (
              <p className="extract-empty">Nothing could be extracted. Add more detail to the note.</p>
            ) : (
              groups.map(([kind, label, rows]) => (
                <div className="extract-group" key={kind}>
                  <div className="extract-group-head">
                    <span className="meta">{label}</span>
                    <span className="tiny dim">{rows.filter((r) => r.verified).length}/{rows.length} verified</span>
                  </div>
                  <div className="extract-list">
                    {rows.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        className={`extract-item ${selected === row.id ? 'active' : ''}`}
                        onClick={() => setSelected(row.id === selected ? null : row.id)}
                        aria-pressed={selected === row.id}
                      >
                        <VerifiedDot verified={row.verified} />
                        <span className="extract-value">
                          {row.value}
                          {row.note ? <small>{row.note}</small> : null}
                        </span>
                        <span className="extract-conf">{Math.round((row.confidence || 0) * 100)}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>

        <div className="case-side">
          <section className="panel">
            <div className="panel-head">
              <h3>Actions</h3>
              <span className="tiny dim">{item.actions.filter((a) => a.status === 'proposed').length} waiting</span>
            </div>
            <div className="panel-body stack-sm">
              {item.actions.map((action) => {
                const extra = extras[action.id];
                const absolute = action.link ? `${window.location.origin}${action.link}` : null;
                return (
                  <div className="action" key={action.id}>
                    <div className="action-top">
                      <h3>{action.title}</h3>
                      {action.status !== 'proposed' ? (
                        <span className={`action-status ${action.status}`}>{action.status}</span>
                      ) : null}
                    </div>
                    <p>{action.detail}</p>
                    <div className="action-foot">
                      <span className="autonomy">
                        <Icon name={action.autonomy === 3 ? 'user' : 'shield'} size={12} />
                        {action.autonomy === 3 ? 'Human-only' : action.autonomy === 2 ? <><b>L2</b> needs approval</> : <><b>L1</b> automatic</>}
                      </span>
                      <div className="spacer" />
                      {action.status === 'proposed' && action.kind === 'emergency_call' ? (
                        <>
                          <a className="btn btn-emergency btn-sm" href={action.payload?.tel || 'tel:112'} onClick={() => runAction(action, 'complete')}>
                            <Icon name="phone" size={13} /> Call {action.payload?.number}
                          </a>
                          <button type="button" className="btn btn-quiet btn-sm" disabled={busyAction === `${action.id}:complete`} onClick={() => runAction(action, 'complete')}>
                            Mark done
                          </button>
                        </>
                      ) : null}
                      {action.status === 'proposed' && action.kind !== 'emergency_call' ? (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => runAction(action, 'decline')} disabled={busyAction?.startsWith(action.id)}>
                            Decline
                          </button>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => runAction(action, 'approve')} disabled={busyAction?.startsWith(action.id)}>
                            {busyAction === `${action.id}:approve` ? 'Working…' : 'Approve'}
                          </button>
                        </>
                      ) : null}
                      {action.status === 'approved' && action.kind !== 'emergency_call' ? (
                        <>
                          {absolute ? (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShareOpen(true)}>
                              <Icon name="external" size={13} /> Open link
                            </button>
                          ) : null}
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => runAction(action, 'complete')} disabled={busyAction === `${action.id}:complete`}>
                            Mark done
                          </button>
                        </>
                      ) : null}
                    </div>

                    {extra?.draft ? (
                      <div className="action-result">
                        <span className="meta">Message for the practice</span>
                        <p>{extra.draft}</p>
                      </div>
                    ) : null}
                    {extra?.steps ? (
                      <div className="action-result">
                        <span className="meta">Referral checklist</span>
                        <ol>{extra.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                      </div>
                    ) : null}
                    {extra?.schedule ? (
                      <div className="action-result">
                        <span className="meta">Reminder schedule</span>
                        <ol>{extra.schedule.map((s) => <li key={s}>{s}</li>)}</ol>
                      </div>
                    ) : null}
                    {action.kind === 'hold_medication' && action.status === 'approved' ? (
                      <div className="action-result">
                        <span className="meta">Added to packet</span>
                        <p>“Do not take: {action.payload?.medication || 'flagged medicine'}” now appears at the top of the handoff.</p>
                      </div>
                    ) : null}
                    {absolute && action.status !== 'declined' ? (
                      <div className="action-result">
                        <div className="linkline">
                          <Icon name="share" size={13} />
                          <span>{absolute}</span>
                        </div>
                        <div className="row" style={{ gap: 6 }}>
                          <CopyButton value={absolute} />
                          <button type="button" className="btn btn-quiet btn-sm" onClick={revokeShare}>Revoke</button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {!item.actions.length ? <p className="tiny dim">No actions proposed for this case.</p> : null}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div><h2>Provenance</h2><p>What the machine could prove.</p></div>
              <Icon name="shield" size={18} className="dim" />
            </div>
            <ConfidenceMeter value={item.confidence} />
            <div className="kv" style={{ marginTop: 16 }}>
              <div className="kv-row"><span className="k">Claims extracted</span><span className="v">{item.extractions.length}</span></div>
              <div className="kv-row"><span className="k">Quotes verified</span><span className="v">{item.extractions.filter((e) => e.verified).length}</span></div>
              <div className="kv-row"><span className="k">Quarantined</span><span className="v">{item.extractions.filter((e) => !e.verified).length}</span></div>
              <div className="kv-row"><span className="k">Engine</span><span className="v">{item.engine === 'llm' ? 'Gemini' : 'Offline extractor'}</span></div>
              <div className="kv-row"><span className="k">Model</span><span className="v mono" style={{ fontSize: 11 }}>{item.model}</span></div>
            </div>
            {item.needsReview ? (
              <div className="notice notice-warn" style={{ marginTop: 14 }}>
                <Icon name="alert" size={15} />
                <span>Some claims could not be matched to the source. Check the amber items before acting.</span>
              </div>
            ) : (
              <div className="notice" style={{ marginTop: 14 }}>
                <Icon name="check" size={15} />
                <span>Every displayed claim was matched back to the source note.</span>
              </div>
            )}
          </section>

          <section className="panel">
            <SourceView
              raw={item.rawInput}
              evidence={item.extractions.find((e) => e.id === selected)?.evidence}
              onClear={() => setSelected(null)}
            />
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
              <span>Expires {formatDate(share.expires_at, { dateStyle: 'medium', timeStyle: 'short' })}. Revoking works instantly.</span>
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
