import React from 'react';
import { Icon } from '../Icons.jsx';
import { CopyButton } from '../ui.jsx';

const AUTONOMY = {
  3: { icon: 'user', label: 'Human-only' },
  2: { icon: 'shield', label: <><b>L2</b> needs approval</> },
  1: { icon: 'shield', label: <><b>L1</b> automatic</> },
};

function AutonomyTag({ level }) {
  const tag = AUTONOMY[level] ?? AUTONOMY[2];
  return (
    <span className="autonomy">
      <Icon name={tag.icon} size={12} />
      {tag.label}
    </span>
  );
}

/** Extra output produced when an action is approved (draft, checklist, schedule). */
function ActionResult({ extra }) {
  if (!extra) return null;
  const blocks = [];
  if (extra.draft) {
    blocks.push(
      <div className="action-result" key="draft">
        <span className="meta">Message for the practice</span>
        <p>{extra.draft}</p>
      </div>,
    );
  }
  if (extra.steps) {
    blocks.push(
      <div className="action-result" key="steps">
        <span className="meta">Referral checklist</span>
        <ol>
          {extra.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>,
    );
  }
  if (extra.schedule) {
    blocks.push(
      <div className="action-result" key="schedule">
        <span className="meta">Reminder schedule</span>
        <ol>
          {extra.schedule.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>,
    );
  }
  return blocks;
}

function Action({ action, extra, busy, onAct, onOpenShare, onRevokeShare }) {
  const busyWith = (verb) => busy === `${action.id}:${verb}`;
  const anyBusy = typeof busy === 'string' && busy.startsWith(action.id);
  const absolute = action.link ? `${window.location.origin}${action.link}` : null;
  const proposed = action.status === 'proposed';
  const isEmergency = action.kind === 'emergency_call';

  return (
    <div className="action">
      <div className="action-top">
        <h3>{action.title}</h3>
        {!proposed ? <span className={`action-status ${action.status}`}>{action.status}</span> : null}
      </div>
      <p>{action.detail}</p>
      <div className="action-foot">
        <AutonomyTag level={action.autonomy} />
        <div className="spacer" />
        {proposed && isEmergency ? (
          <>
            <a
              className="btn btn-emergency btn-sm"
              href={action.payload?.tel || 'tel:112'}
              onClick={() => onAct(action, 'complete')}
            >
              <Icon name="phone" size={13} /> Call {action.payload?.number}
            </a>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              disabled={busyWith('complete')}
              onClick={() => onAct(action, 'complete')}
            >
              Mark done
            </button>
          </>
        ) : null}
        {proposed && !isEmergency ? (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAct(action, 'decline')} disabled={anyBusy}>
              Decline
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onAct(action, 'approve')} disabled={anyBusy}>
              {busyWith('approve') ? 'Working…' : 'Approve'}
            </button>
          </>
        ) : null}
        {action.status === 'approved' && !isEmergency ? (
          <>
            {absolute ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenShare}>
                <Icon name="external" size={13} /> Open link
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onAct(action, 'complete')}
              disabled={busyWith('complete')}
            >
              Mark done
            </button>
          </>
        ) : null}
      </div>

      <ActionResult extra={extra} />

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
            <button type="button" className="btn btn-quiet btn-sm" onClick={onRevokeShare}>
              Revoke
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Proposed actions, each requiring the user's approval before anything leaves Relay. */
export default function CaseActions({ item, extras, busyAction, onAction, onOpenShare, onRevokeShare }) {
  const waiting = item.actions.filter((action) => action.status === 'proposed').length;
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Actions</h3>
        <span className="tiny dim">{waiting} waiting</span>
      </div>
      <div className="panel-body stack-sm">
        {item.actions.map((action) => (
          <Action
            key={action.id}
            action={action}
            extra={extras[action.id]}
            busy={busyAction}
            onAct={onAction}
            onOpenShare={onOpenShare}
            onRevokeShare={onRevokeShare}
          />
        ))}
        {!item.actions.length ? <p className="tiny dim">No actions proposed for this case.</p> : null}
      </div>
    </section>
  );
}
