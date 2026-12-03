import React from 'react';
import { Icon } from '../Icons.jsx';

function Finding({ finding }) {
  const { severity, title, detail, recommendedAction, ruleId, evidence } = finding;
  const quote = evidence ? ` · “${evidence.slice(0, 90)}${evidence.length > 90 ? '…' : ''}”` : '';
  return (
    <div className="finding">
      <span className={`sev sev-${severity}`}>{severity}</span>
      <div>
        <h3>{title}</h3>
        <p>{detail}</p>
        <div className="rec">
          <Icon name="arrowRight" size={14} />
          <span>{recommendedAction}</span>
        </div>
        <div className="rule-id">
          {ruleId}
          {quote}
        </div>
      </div>
    </div>
  );
}

/** Every rule that fired, with the quote it fired on. */
export default function SafetyFindings({ findings }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Safety findings</h3>
        <span className="chip" style={{ height: 22, fontSize: 11 }}>
          {findings.length} rule{findings.length === 1 ? '' : 's'}
        </span>
      </div>
      {findings.length === 0 ? (
        <div className="panel-body">
          <p className="dim tiny">
            No safety rule fired on the supplied text. That is not reassurance — it means nothing in this note
            matched a known rule.
          </p>
        </div>
      ) : (
        <div className="findings">
          {findings.map((finding) => (
            <Finding key={finding.id} finding={finding} />
          ))}
        </div>
      )}
    </section>
  );
}
