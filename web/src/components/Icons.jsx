import React from 'react';

const PATHS = {
  logo: (
    <>
      <path d="M4 16.5c5 0 7.4-2.4 8-7 1 4.6 3.4 7 8 7" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="6.4" r="1.9" fill="currentColor" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />,
  arrowRight: <path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  arrowLeft: <path d="M20 12H5m6-6-6 6 6 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  check: <path d="m4 12.5 5 5L20 6.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  x: <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />,
  alert: (
    <>
      <path d="M12 3.5 2.8 19.2a1 1 0 0 0 .9 1.5h16.6a1 1 0 0 0 .9-1.5L12 3.5Z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />
      <path d="M12 9v4.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="16.6" r="1" fill="currentColor" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5.2c0 4.4 3 8.2 7.5 9.8 4.5-1.6 7.5-5.4 7.5-9.8V6L12 3Z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />
      <path d="m8.6 11.8 2.4 2.4 4.4-4.6" stroke="currentColor" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  ),
  camera: (
    <>
      <path d="M3.5 8.5h3l1.6-2.4h7.8L17.5 8.5h3v10h-17v-10Z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />
      <circle cx="12" cy="13.4" r="3.2" stroke="currentColor" strokeWidth="1.7" fill="none" />
    </>
  ),
  file: (
    <>
      <path d="M6 3h7l5 5v13H6V3Z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />
      <path d="M13 3v5h5M9 13h6M9 17h6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  ),
  spark: <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.4l-1.9-5.6L4.5 10.9 10.1 9 12 3.5Z" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round" />,
  chart: (
    <>
      <path d="M4 20V4M4 20h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M7.5 16v-4M11.5 16V7.5M15.5 16v-6M19.5 16V5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  list: (
    <>
      <path d="M4 6.5h16M4 12h16M4 17.5h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
    </>
  ),
  logout: (
    <>
      <path d="M14 5H6v14h8M17 8.5l3.5 3.5L17 15.5M10 12h10" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="12" rx="2" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.6" fill="none" />
    </>
  ),
  download: <path d="M12 4v10m0 0 4-4m-4 4-4-4M5 18v2h14v-2" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  external: <path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.2" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 6.5h15M9 6.5V4.5h6v2M6.5 6.5 7.4 20h9.2l.9-13.5M10 10.5v5.5M14 10.5v5.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  share: (
    <>
      <circle cx="17.5" cy="6" r="2.6" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <circle cx="6" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <circle cx="17.5" cy="18" r="2.6" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <path d="m8.4 10.8 6.8-3.6M8.4 13.2l6.8 3.6" stroke="currentColor" strokeWidth="1.6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.6" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="M4.5 20.5c.7-3.7 3.8-5.6 7.5-5.6s6.8 1.9 7.5 5.6" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2.2" stroke="currentColor" strokeWidth="1.7" fill="none" />
      <path d="M8.5 10V7.8a3.5 3.5 0 1 1 7 0V10M12 14v2.5" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />,
  phone: <path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinejoin="round" />,
  quote: <path d="M9 6C6 7.4 4.5 9.9 4.5 13v5h5.2v-6H6.9c.2-1.6 1-2.6 2.6-3.3L9 6Zm10 0c-3 1.4-4.5 3.9-4.5 7v5h5.2v-6h-2.8c.2-1.6 1-2.6 2.6-3.3L19 6Z" fill="currentColor" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <circle cx="12" cy="12" r="2.8" stroke="currentColor" strokeWidth="1.6" fill="none" />
    </>
  ),
  refresh: <path d="M20 11a8 8 0 1 0-2.4 6.2M20 5.5V11h-5.5" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  chevron: <path d="m8 10 4 4 4-4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  play: <path d="M7 4.8 19 12 7 19.2V4.8Z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" />,
  building: (
    <>
      <path d="M4 20V7l8-3 8 3v13M4 20h16M9 20v-5h6v5M8 9h1.5M14.5 9H16M8 12.5h1.5M14.5 12.5H16" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
};

export function Icon({ name, size = 18, className = '', strokeWidth }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      style={strokeWidth ? { strokeWidth } : undefined}
    >
      {PATHS[name] || PATHS.file}
    </svg>
  );
}
