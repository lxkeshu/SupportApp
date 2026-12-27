import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchGmailInboxStatus,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications.js';
import { useAuth } from '../hooks/useAuth.js';
import { NotificationContext } from './notificationContext.js';

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const isAgent = user?.role === 'agent';

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasUnreadGmail, setHasUnreadGmail] = useState(false);
  const [liveAlert, setLiveAlert] = useState(null);

  const seenIdsRef = useRef(null);

  const refreshNotifications = useCallback(async () => {
    if (!isAgent) return;
    try {
      const data = await fetchNotifications();
      const list = data.notifications || [];

      if (seenIdsRef.current === null) {
        seenIdsRef.current = new Set(list.map((n) => n.id));
      } else {
        const newlyArrived = list.filter(
          (n) => !n.read && !seenIdsRef.current.has(n.id)
        );
        for (const n of list) {
          seenIdsRef.current.add(n.id);
        }

        const assignmentAlert = newlyArrived.find(
          (n) => n.type === 'ticket_assigned' || n.type === 'assignment_request'
        );
        if (assignmentAlert) {
          setLiveAlert(assignmentAlert);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification(assignmentAlert.title, {
              body: assignmentAlert.message,
            });
          }
        }
      }

      setNotifications(list);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Non-blocking poll
    }
  }, [isAgent]);

  const refreshInboxStatus = useCallback(async () => {
    if (!isAgent) return;
    try {
      const status = await fetchGmailInboxStatus();
      setHasUnreadGmail(Boolean(status.hasUnread));
    } catch {
      // Non-blocking poll
    }
  }, [isAgent]);

  useEffect(() => {
    if (!isAgent) {
      seenIdsRef.current = null;
      return undefined;
    }

    let active = true;
    const runNotifs = () => {
      if (active) refreshNotifications();
    };
    const runInbox = () => {
      if (active) refreshInboxStatus();
    };

    const initTimer = setTimeout(() => {
      runNotifs();
      runInbox();
    }, 0);

    const notifPoll = setInterval(runNotifs, 15000);
    const inboxPoll = setInterval(runInbox, 30000);

    return () => {
      active = false;
      clearTimeout(initTimer);
      clearInterval(notifPoll);
      clearInterval(inboxPoll);
    };
  }, [isAgent, refreshNotifications, refreshInboxStatus]);

  const markRead = useCallback(async (id) => {
    await markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const dismissAlert = useCallback(() => {
    setLiveAlert(null);
  }, []);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      hasUnreadGmail,
      liveAlert,
      markRead,
      markAllRead,
      dismissAlert,
      refreshNotifications,
      refreshInboxStatus,
    }),
    [
      notifications,
      unreadCount,
      hasUnreadGmail,
      liveAlert,
      markRead,
      markAllRead,
      dismissAlert,
      refreshNotifications,
      refreshInboxStatus,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}
