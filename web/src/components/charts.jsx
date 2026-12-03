import React from 'react';
import { RISK_LABEL } from '../lib/api.js';

export function BarSeries({ data, height = 132, xKey = 'day', yKey = 'count', accent = 'emergencies' }) {
  const max = Math.max(1, ...data.map((d) => d[yKey] || 0));
  if (!data.length) {
    return <p className="chart-empty">No cases in this window yet.</p>;
  }
  const total = data.reduce((sum, d) => sum + (d[yKey] || 0), 0);
  const emergencies = data.reduce((sum, d) => sum + (d[accent] || 0), 0);
  return (
    <div
      className="bars"
      style={{ height }}
      role="img"
      aria-label={`Intake volume for the last ${data.length} days: ${total} case${total === 1 ? '' : 's'}, ${emergencies} emergenc${emergencies === 1 ? 'y' : 'ies'}.`}
    >
      {data.map((d) => {
        const value = d[yKey] || 0;
        const emergencies = d[accent] || 0;
        const pct = (value / max) * 100;
        return (
          <div className="bar-col" key={d[xKey]}>
            <div className="bar-track">
              <div
                className={`bar ${emergencies ? 'bar-alert' : ''}`}
                style={{ height: `${Math.max(value ? 6 : 0, pct)}%` }}
                title={`${d[xKey]}: ${value} case${value === 1 ? '' : 's'}${emergencies ? `, ${emergencies} emergency` : ''}`}
              />
            </div>
            <span className="bar-label">{shortDay(d[xKey])}</span>
          </div>
        );
      })}
    </div>
  );
}

function shortDay(day) {
  if (!day) return '';
  const d = new Date(`${day}T00:00:00`);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const RISK_COLOR = {
  emergency: 'var(--red)',
  urgent: 'var(--amber)',
  review: 'var(--teal)',
  routine: 'var(--sage)',
};

export function RiskBar({ rows }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0) || 1;
  const order = ['emergency', 'urgent', 'review', 'routine'];
  const sorted = order.map((risk) => rows.find((r) => r.risk === risk) || { risk, count: 0 });
  return (
    <div className="riskbar">
      <div className="riskbar-track" aria-hidden="true">
        {sorted.map((row) =>
          row.count ? (
            <span
              key={row.risk}
              className="riskbar-seg"
              style={{ width: `${(row.count / total) * 100}%`, background: RISK_COLOR[row.risk] }}
              title={`${RISK_LABEL[row.risk]}: ${row.count}`}
            />
          ) : null,
        )}
      </div>
      <ul className="legend">
        {sorted.map((row) => (
          <li key={row.risk}>
            <span className="legend-dot" style={{ background: RISK_COLOR[row.risk] }} />
            <span>{RISK_LABEL[row.risk]}</span>
            <strong>{row.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Donut({ value = 0, label, sublabel, size = 96 }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${label} ${pct}%`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={pct >= 85 ? 'var(--teal)' : pct >= 60 ? 'var(--amber)' : 'var(--red)'}
          strokeWidth="9"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="donut-center">
        <strong>{pct}%</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

export function HBar({ rows, labelKey = 'title', valueKey = 'count' }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey] || 0));
  if (!rows.length) return <p className="chart-empty">No safety rules have fired yet.</p>;
  return (
    <ul className="hbars">
      {rows.map((row) => (
        <li key={row.ruleId || row[labelKey]}>
          <span className="hbar-label">{row[labelKey]}</span>
          <span className="hbar-track" aria-hidden="true">
            <span className="hbar-fill" style={{ width: `${((row[valueKey] || 0) / max) * 100}%` }} />
          </span>
          <span className="hbar-value">{row[valueKey]}</span>
        </li>
      ))}
    </ul>
  );
}
