import { apiRequest } from './client.js';

export async function fetchNotifications() {
  return apiRequest('/api/notifications');
}

export async function markNotificationRead(id) {
  return apiRequest(`/api/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export async function markAllNotificationsRead() {
  return apiRequest('/api/notifications/read-all', {
    method: 'POST',
  });
}

export async function fetchGmailInboxStatus() {
  return apiRequest('/api/tickets/inbox-status');
}
