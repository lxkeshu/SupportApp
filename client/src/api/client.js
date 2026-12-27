export const API_BASE = import.meta.env.VITE_API_URL || '';

let cachedCsrfToken = null;

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCsrfCookie() {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('csrfToken='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

async function ensureCsrfToken() {
  if (cachedCsrfToken) return cachedCsrfToken;

  const cookieToken = readCsrfCookie();
  if (cookieToken) {
    cachedCsrfToken = cookieToken;
    return cachedCsrfToken;
  }

  const res = await fetch(`${API_BASE}/api/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiError(
      `Failed to initialize security token (${res.status}).`,
      res.status,
      'CSRF_INIT_FAILED'
    );
  }
  const data = await res.json();
  cachedCsrfToken = data.csrfToken;
  return cachedCsrfToken;
}

export function clearCachedCsrfToken() {
  cachedCsrfToken = null;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...options,
    method,
    headers,
    credentials: 'include',
    body:
      options.body !== undefined && !(options.body instanceof FormData) && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errPayload = data?.error || {};
    throw new ApiError(
      errPayload.message || `Request failed (${response.status})`,
      response.status,
      errPayload.code || 'REQUEST_FAILED',
      errPayload.details
    );
  }

  return data;
}
