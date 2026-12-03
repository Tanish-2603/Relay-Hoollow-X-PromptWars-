import React from 'react';
import { VerifiedDot } from '../ui.jsx';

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

/**
 * Claims grouped by kind, each row selectable so its quote can be highlighted
 * in the source note. Grouping lives here so the page stays declarative.
 */
export default function ExtractedClaims({ extractions, selected, onSelect }) {
  const groups = Object.entries(GROUP_LABEL)
    .map(([kind, label]) => [kind, label, extractions.filter((row) => row.kind === kind)])
    .filter(([, , rows]) => rows.length > 0);

  if (!extractions.length) {
    return <p className="extract-empty">Nothing could be extracted. Add more detail to the note.</p>;
  }

  return groups.map(([kind, label, rows]) => (
    <div className="extract-group" key={kind}>
      <div className="extract-group-head">
        <span className="meta">{label}</span>
        <span className="tiny dim">
          {rows.filter((row) => row.verified).length}/{rows.length} verified
        </span>
      </div>
      <div className="extract-list">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className={`extract-item ${selected === row.id ? 'active' : ''}`}
            onClick={() => onSelect(row.id === selected ? null : row.id)}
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
  ));
}
