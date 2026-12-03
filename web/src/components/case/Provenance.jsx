import React from 'react';
import { Icon } from '../Icons.jsx';
import { ConfidenceMeter } from '../ui.jsx';

/** What the machine could prove: grounding rate, counts and engine identity. */
export default function Provenance({ item }) {
  const verified = item.extractions.filter((row) => row.verified).length;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Provenance</h2>
          <p>What the machine could prove.</p>
        </div>
        <Icon name="shield" size={18} className="dim" />
      </div>
      <ConfidenceMeter value={item.confidence} />
      <div className="kv" style={{ marginTop: 16 }}>
        <div className="kv-row">
          <span className="k">Claims extracted</span>
          <span className="v">{item.extractions.length}</span>
        </div>
        <div className="kv-row">
          <span className="k">Quotes verified</span>
          <span className="v">{verified}</span>
        </div>
        <div className="kv-row">
          <span className="k">Quarantined</span>
          <span className="v">{item.extractions.length - verified}</span>
        </div>
        <div className="kv-row">
          <span className="k">Engine</span>
          <span className="v">{item.engine === 'llm' ? 'Gemini' : 'Offline extractor'}</span>
        </div>
        <div className="kv-row">
          <span className="k">Model</span>
          <span className="v mono" style={{ fontSize: 11 }}>{item.model}</span>
        </div>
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
  );
}
