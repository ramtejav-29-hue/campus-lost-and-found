/* API boundary for future Express integration. No local mock or persistence is used. */
const isLiveServer = window.location?.port === '5500';
const liveServerApi = isLiveServer ? `${window.location.protocol}//${window.location.hostname}:3000/api/v1` : '/api/v1';
window.PORTAL_API_BASE = window.PORTAL_API_BASE || liveServerApi;

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const csrfCookie = document.cookie.split('; ').find((entry) => entry.startsWith('csrfToken='));
  if (csrfCookie && !['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())) {
    headers.set('X-CSRF-Token', decodeURIComponent(csrfCookie.split('=').slice(1).join('=')));
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let response;
  try {
    response = await fetch(`${window.PORTAL_API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include'
    });
  } catch {
    throw new Error('The portal service is not connected yet. Please try again after the API is available.');
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.toLowerCase().includes('application/json');
  if (!isJson) {
    const error = new Error('The portal API is unavailable or returned an unexpected response. Please try again when the API is available.');
    error.status = response.status;
    throw error;
  }
  let payload;
  try { payload = await response.json(); }
  catch {
    const error = new Error('The portal API returned an invalid response. Please try again later.');
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.details = payload?.error?.details || [];
    if (response.status === 401 && !['/auth/login', '/auth/register'].includes(path)) {
      document.dispatchEvent(new CustomEvent('portal:session-expired'));
    }
    throw error;
  }
  return payload;
}

const PortalAPI = {
  request: apiRequest,
  get: (path) => apiRequest(path),
  post: (path, body, options = {}) => apiRequest(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body), ...options }),
  patch: (path, body, options = {}) => apiRequest(path, { method: 'PATCH', body: body instanceof FormData ? body : JSON.stringify(body), ...options }),
  delete: (path) => apiRequest(path, { method: 'DELETE' })
};
window.PortalAPI = PortalAPI;
