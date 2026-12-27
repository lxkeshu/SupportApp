import { apiRequest, clearCachedCsrfToken } from './client.js';

export async function fetchCurrentUser() {
  return apiRequest('/api/auth/me');
}

export async function registerAgent({ name, email, password }) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name, email, password },
  });
}

export async function loginUser({ email, password }) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export async function logoutUser() {
  const result = await apiRequest('/api/auth/logout', {
    method: 'POST',
  });
  clearCachedCsrfToken();
  return result;
}

export async function updateAvailabilityStatus(availabilityStatus) {
  return apiRequest('/api/auth/availability', {
    method: 'PATCH',
    body: { availabilityStatus },
  });
}

export async function sendHeartbeat() {
  return apiRequest('/api/auth/heartbeat', {
    method: 'POST',
  });
}
