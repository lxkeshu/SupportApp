import { apiRequest } from './client.js';

export async function fetchAdminCategories() {
  return apiRequest('/api/admin/categories');
}

export async function createAdminCategory({ name, subCategories }) {
  return apiRequest('/api/admin/categories', {
    method: 'POST',
    body: { name, subCategories },
  });
}

export async function updateAdminCategory(id, payload) {
  return apiRequest(`/api/admin/categories/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteAdminCategory(id) {
  return apiRequest(`/api/admin/categories/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminClients() {
  return apiRequest('/api/admin/clients');
}

export async function createAdminClient({ name }) {
  return apiRequest('/api/admin/clients', {
    method: 'POST',
    body: { name },
  });
}

export async function updateAdminClient(id, payload) {
  return apiRequest(`/api/admin/clients/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminAgents() {
  return apiRequest('/api/admin/agents');
}

export async function updateAdminAgent(id, payload) {
  return apiRequest(`/api/admin/agents/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminInsights() {
  return apiRequest('/api/admin/insights');
}
