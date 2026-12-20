// Thin client for the server API. Every call carries the session cookie; the
// server decides what this user may see or change.
async function request(path, { method = 'GET', body, query } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v))}` : '';
  const res = await fetch(`/api/${path}${qs}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.reasons = data.reasons;
    throw err;
  }
  return data;
}

export const api = {
  session: () => request('auth'),
  login: (email, password) => request('auth', { method: 'POST', body: { email, password } }),
  logout: () => request('auth', { method: 'POST', body: { action: 'logout' } }),
  internalState: () => request('state'),
  internalAction: (action, payload = {}) => request('state', { method: 'POST', body: { action, ...payload } }),
  founderView: (asOf) => request('founder', { query: { asOf } }),
  founderAction: (action, payload = {}) => request('founder', { method: 'POST', body: { action, ...payload } }),
  ai: (action, payload = {}) => request('ai', { method: 'POST', body: { action, ...payload } })
};
