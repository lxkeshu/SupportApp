import { useContext } from 'react';
import { NotificationContext } from '../context/notificationContext.js';

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside a NotificationProvider');
  }
  return ctx;
}
