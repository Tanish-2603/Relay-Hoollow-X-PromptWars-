let csrfToken = null;

export function setCsrf(token) {
  csrfToken = token;
}

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'ERROR', fields = null } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/**
 * Single fetch wrapper: same-origin cookies, CSRF echo, JSON errors, no cache.
 * Callers never see HTML error pages from a proxy.
 */
export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && method !== 'HEAD' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach Relay. Is the server still running?', { status: 0, code: 'NETWORK' });
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError('Unexpected response from the server.', { status: response.status, code: 'BAD_RESPONSE' });
  }

  if (response.status === 401 && data?.error?.code === 'SESSION_EXPIRED') {
    setCsrf(null);
    window.dispatchEvent(new CustomEvent('relay:session-expired'));
  }
  if (!response.ok) {
    throw new ApiError(data?.error?.message || 'Something went wrong.', {
      status: response.status,
      code: data?.error?.code || 'ERROR',
      fields: data?.error?.fields || null,
    });
  }
  return data;
}

export const formatDate = (iso, opts = { dateStyle: 'medium' }) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(undefined, opts);
  } catch {
    return iso;
  }
};

export const relativeTime = (iso) => {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(iso, { month: 'short', day: 'numeric' });
};

export const RISK_LABEL = {
  emergency: 'Emergency',
  urgent: 'Same day',
  review: 'Review',
  routine: 'Routine',
};
