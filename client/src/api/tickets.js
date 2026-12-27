import { apiRequest } from './client.js';

export async function listTickets(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const qs = query.toString();
  return apiRequest(`/api/tickets${qs ? `?${qs}` : ''}`);
}

export async function createTicket(payload) {
  return apiRequest('/api/tickets', {
    method: 'POST',
    body: payload,
  });
}

export async function getTicket(id) {
  return apiRequest(`/api/tickets/${id}`);
}

export async function updateTicket(id, payload) {
  return apiRequest(`/api/tickets/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function claimTicket(id) {
  return apiRequest(`/api/tickets/${id}/claim`, {
    method: 'POST',
  });
}

export async function sendCustomerEmail(id, payload) {
  return apiRequest(`/api/tickets/${id}/send-email`, {
    method: 'POST',
    body: payload,
  });
}

export async function syncGmailInbox() {
  return apiRequest('/api/tickets/sync-gmail', {
    method: 'POST',
  });
}

export async function requestTicketAssignment(id, { toAgentId, note }) {
  return apiRequest(`/api/tickets/${id}/assign-request`, {
    method: 'POST',
    body: { toAgentId, note },
  });
}

export async function respondAssignmentRequest(id, { decision, note = '' }) {
  return apiRequest(`/api/tickets/${id}/assign-request/respond`, {
    method: 'POST',
    body: { decision, note },
  });
}

export async function cancelAssignmentRequest(id) {
  return apiRequest(`/api/tickets/${id}/assign-request`, {
    method: 'DELETE',
  });
}

export async function listTicketMessages(id) {
  return apiRequest(`/api/tickets/${id}/messages`);
}

export async function postTicketMessage(id, { body, attachments = [] }) {
  return apiRequest(`/api/tickets/${id}/messages`, {
    method: 'POST',
    body: { body, attachments },
  });
}

export async function listTicketEvents(id) {
  return apiRequest(`/api/tickets/${id}/events`);
}

export async function fetchClients() {
  return apiRequest('/api/clients');
}

export async function fetchCategories() {
  return apiRequest('/api/categories');
}

export async function fetchAgents() {
  return apiRequest('/api/agents');
}
