import React, { useMemo } from 'react';
import { Icon } from '../Icons.jsx';

/**
 * The original note, with the selected claim's quote highlighted verbatim.
 * If the stored quote cannot be found, the mismatch is stated rather than hidden.
 */
export default function SourceView({ raw, evidence, onClear }) {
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
