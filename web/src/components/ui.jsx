import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import { RISK_LABEL } from '../lib/api.js';

export function Logo({ size = 'md', tone = 'ink', as: Tag = 'span' }) {
  return (
    <Tag className={`logo logo-${size} logo-${tone}`}>
      <span className="logo-mark" aria-hidden="true">
        <Icon name="logo" size={size === 'lg' ? 30 : 22} />
      </span>
      <span className="logo-word">Relay</span>
    </Tag>
  );
}

export function Spinner({ size = 18, label = 'Loading' }) {
  return (
    <span className="spinner-wrap" role="status" aria-live="polite">
      <span className="spinner" style={{ width: size, height: size }} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function RiskBadge({ level, escalated = false, size = 'md' }) {
  const label = RISK_LABEL[level] || 'Review';
  return (
    <span className={`risk risk-${level} risk-${size}`}>
      <span className="risk-dot" aria-hidden="true" />
      {label}
      {escalated ? (
        <>
          <span className="risk-flag" aria-hidden="true" title="Raised by the deterministic safety engine">↑</span>
          <span className="sr-only"> — raised by the safety engine</span>
        </>
      ) : null}
    </span>
  );
}

export function VerifiedDot({ verified, size = 16 }) {
  return (
    <span
      className={`vdot ${verified ? 'vdot-ok' : 'vdot-warn'}`}
      title={verified ? 'Quote verified against the source' : 'Could not be grounded in the source'}
      style={{ width: size, height: size }}
    >
      <Icon name={verified ? 'check' : 'alert'} size={size - 5} />
      <span className="sr-only">{verified ? 'Verified against the source' : 'Unverified — quarantined'}</span>
    </span>
  );
}

export function ConfidenceMeter({ value = 0, label = 'Grounded claims', compact = false }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`meter ${compact ? 'meter-compact' : ''}`}>
      <div className="meter-head">
        <span className="meta">{label}</span>
        <span className="meter-value">{pct}%</span>
      </div>
      <div className="meter-track" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <span className={`meter-fill ${pct >= 85 ? 'ok' : pct >= 60 ? 'warn' : 'bad'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Stat({ label, value, note, tone = 'default', icon }) {
  return (
    <div className={`stat stat-${tone}`}>
      <div className="stat-top">
        <span className="meta">{label}</span>
        {icon ? <Icon name={icon} size={16} className="stat-icon" /> : null}
      </div>
      <div className="stat-value">{value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
    </div>
  );
}

export function EmptyState({ title, body, action, icon = 'file' }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={22} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function Field({ label, hint, error, htmlFor, children, required }) {
  const reactId = useId();
  const controlId = htmlFor || `field-${reactId}`;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  // Only direct host elements are cloned: composed children (a wrapped input, a
  // row of checks) keep their own structure instead of receiving props on a Fragment.
  const control =
    React.isValidElement(children) && typeof children.type === 'string'
      ? React.cloneElement(children, {
          id: children.props.id || controlId,
          'aria-invalid': error ? true : undefined,
          'aria-describedby':
            [children.props['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined,
          'aria-required': required ? true : undefined,
        })
      : children;

  return (
    <div className={`field ${error ? 'field-error' : ''}`}>
      {label ? (
        <label htmlFor={htmlFor || controlId} className="field-label">
          {label} {required ? <span className="req" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      {control}
      {error ? (
        <p className="field-error-text" id={errorId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint" id={hintId}>{hint}</p>
      ) : null}
    </div>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, children, footer, wide = false }) {
  const dialogRef = useRef(null);
  const restoreRef = useRef(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  const bodyId = useId();
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    restoreRef.current = document.activeElement;
    const node = dialogRef.current;
    const focusables = () =>
      Array.from(node?.querySelectorAll(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null);
    (focusables()[0] ?? node)?.focus();

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      // Send focus back to whatever opened the dialog.
      if (restoreRef.current instanceof HTMLElement) restoreRef.current.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeRef.current?.()}>
      <div
        className={`modal ${wide ? 'modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="modal-body" id={bodyId}>{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function CopyButton({ value, children = 'Copy', className = 'btn btn-ghost btn-sm' }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(value);
          } else {
            // Clipboard API needs a secure context; keep a manual fallback.
            const area = document.createElement('textarea');
            area.value = value;
            area.setAttribute('readonly', '');
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            document.execCommand('copy');
            document.body.removeChild(area);
          }
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} size={15} />
      {copied ? 'Copied' : children}
    </button>
  );
}

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'default') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4600);
  }, []);
  const dismiss = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);
  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast toast-${t.tone}`}
            role={t.tone === 'error' ? 'alert' : 'status'}
            aria-atomic="true"
          >
            <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'success' ? 'check' : 'spark'} size={16} />
            <span>{t.message}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function SectionHead({ eyebrow, title, body, action }) {
  return (
    <div className="section-head">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2>{title}</h2>
        {body ? <p className="section-body">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ChannelTag({ channel }) {
  const map = { text: ['file', 'Typed'], voice: ['mic', 'Voice'], photo: ['camera', 'Photo'] };
  const [icon, label] = map[channel] || map.text;
  return (
    <span className="channel">
      <Icon name={icon} size={14} />
      {label}
    </span>
  );
}

export function Skeleton({ lines = 3, label = 'Loading content' }) {
  return (
    <div>
      <span className="sr-only" role="status">{label}…</span>
      <div className="skeleton" aria-hidden="true">
        {Array.from({ length: lines }).map((_, i) => (
          <span key={i} style={{ width: `${88 - i * 11}%` }} />
        ))}
      </div>
    </div>
  );
}
