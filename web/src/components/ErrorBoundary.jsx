import React from 'react';

/**
 * Last line of defence against a render-time exception. Without it a single bad
 * component unmounts the whole tree and the user sees a blank page — in a tool
 * people use for medical handoffs that is the worst possible failure mode, so we
 * keep a calm, actionable fallback on screen instead.
 *
 * Pass `resetKey` (e.g. the current pathname) to clear the error automatically
 * when the user navigates somewhere else.
 */
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Surface it for debugging; never include user content in the message.
    console.error('[relay] render error', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main id="main-content" role="alert" className="empty" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
        <div style={{ maxWidth: 460, textAlign: 'center', display: 'grid', gap: 12 }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>Something went wrong on this screen</h1>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            Your saved cases are safe. Reload to try again, or go back to your overview.
          </p>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: 13 }}>
            If this is an emergency, call your local emergency number now — do not wait for Relay.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <a className="btn btn-ghost" href="/app">
              Back to overview
            </a>
          </div>
        </div>
      </main>
    );
  }
}
