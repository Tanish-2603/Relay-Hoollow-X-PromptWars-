import React from 'react';
import { Icon } from '../Icons.jsx';

/** The plain-language summary, the risk rationale and the patient facts behind it. */
export default function CaseSummary({ item }) {
  return (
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
          {item.patient.sex && item.patient.sex !== 'unknown' ? (
            <span className="chip">{item.patient.sex}</span>
          ) : null}
          {item.patient.pregnancy ? <span className="chip chip-warn">Pregnancy recorded</span> : null}
          <span className="chip chip-verified">
            <Icon name="check" size={12} /> {Math.round(item.confidence * 100)}% grounded
          </span>
        </div>
      ) : null}
    </section>
  );
}
