import React from 'react';
import { Icon } from '../Icons.jsx';

/**
 * Status notices under the risk banner: an AI override, a failed analysis and
 * any embedded instructions that were neutralised. Each states what happened
 * and what the reader should do about it.
 */
export default function CaseNotices({ item }) {
  const injections = item.injectionFlags ?? [];

  return (
    <>
      {item.escalated ? (
        <div className="notice" style={{ marginTop: 12 }}>
          <Icon name="shield" size={16} />
          <span>
            <strong>Override recorded.</strong> AI intent <code className="mono">{item.aiIntent}</code> → final risk{' '}
            <strong>{item.riskLevel}</strong>. The rule that fired is named in “Why this risk level” and in the audit
            trail.
          </span>
        </div>
      ) : null}

      {item.error ? (
        <div className="notice notice-warn" style={{ marginTop: 12 }}>
          <Icon name="alert" size={16} /> <span>{item.error}</span>
        </div>
      ) : null}

      {injections.length > 0 ? (
        <div className="notice notice-danger" style={{ marginTop: 12 }}>
          <Icon name="lock" size={16} />
          <span>
            <strong>
              {injections.length} embedded instruction{injections.length > 1 ? 's' : ''} neutralised.
            </strong>{' '}
            The note tried to instruct the system ({injections.map((flag) => flag.code).join(', ')}). It was stripped
            before analysis and never executed. The clinical content was still extracted.
          </span>
        </div>
      ) : null}
    </>
  );
}
