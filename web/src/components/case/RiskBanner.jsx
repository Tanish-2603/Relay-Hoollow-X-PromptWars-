import React from 'react';
import { Icon } from '../Icons.jsx';

/** The risk banner: a human must act now, or a graded follow-up recommendation. */
export default function RiskBanner({ item, emergencyAction, onComplete, onCreateShare }) {
  if (item.riskLevel === 'emergency') {
    return (
      <div className="banner banner-emergency fade-in" style={{ marginTop: 20 }}>
        <span className="banner-icon">
          <Icon name="alert" size={18} />
        </span>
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
                onClick={() => onComplete(emergencyAction)}
              >
                <Icon name="phone" size={14} /> Call {emergencyAction.payload.number} now
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ background: 'rgba(255,255,255,0.7)' }}
              onClick={onCreateShare}
            >
              Create the handoff
            </button>
          </div>
        </div>
      </div>
    );
  }

  const heading =
    item.riskLevel === 'urgent'
      ? 'Same-day review recommended'
      : item.riskLevel === 'review'
        ? 'Worth a clinician’s eyes'
        : 'Routine follow-up';

  return (
    <div className={`banner banner-${item.riskLevel}`} style={{ marginTop: 20 }}>
      <span className="banner-icon">
        <Icon name="shield" size={18} />
      </span>
      <div>
        <h3>{heading}</h3>
        <p>{item.decisionReason}</p>
      </div>
    </div>
  );
}
