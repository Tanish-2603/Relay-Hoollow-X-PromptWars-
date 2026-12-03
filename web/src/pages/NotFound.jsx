import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ textAlign: 'center', maxWidth: 460 }}>
        <Logo size="lg" />
        <h1 className="serif" style={{ fontSize: 40, margin: '24px 0 10px', letterSpacing: '-0.02em' }}>
          That page isn’t part of the bridge.
        </h1>
        <p className="dim" style={{ fontSize: 14.5 }}>
          The link may be old, or the case may have been deleted. Your workspace is still where you left it.
        </p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 22 }}>
          <Link to="/app" className="btn btn-primary">Go to my workspace</Link>
          <Link to="/" className="btn btn-ghost">Home</Link>
        </div>
      </div>
    </main>
  );
}
