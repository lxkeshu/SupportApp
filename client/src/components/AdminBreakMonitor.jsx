import { AlertTriangle, Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchAdminAgents } from '../api/admin.js';
import { API_BASE } from '../api/client.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatElapsed, getStatusMeta } from '../lib/breakLimits.js';
import { Button } from './ui/button.jsx';

export function AdminBreakMonitor() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [agents, setAgents] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const alertedRef = useRef(new Set());

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    const loadAgents = () => {
      fetchAdminAgents()
        .then((data) => {
          if (active) setAgents(data.agents || []);
        })
        .catch(() => {
          // Non-blocking background poll
        });
    };

    loadAgents();
    const pollId = setInterval(loadAgents, 5000);
    const tickId = setInterval(() => setNow(Date.now()), 1000);

    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`${API_BASE}/api/admin/stream`, { withCredentials: true });
      es.addEventListener('agents_updated', loadAgents);
    }

    return () => {
      active = false;
      clearInterval(pollId);
      clearInterval(tickId);
      es?.close();
    };
  }, [isAdmin]);

  // Compute agents currently over their break limit
  const exceededAgents = agents.filter((ag) => {
    if (
      !ag.isActive ||
      !ag.isOnline ||
      ag.availabilityStatus === 'available' ||
      ag.availabilityStatus === 'offline'
    ) {
      return false;
    }
    const meta = getStatusMeta(ag.availabilityStatus);
    if (!meta.limitMinutes || !ag.statusChangedAt) return false;
    const elapsedMs = now - new Date(ag.statusChangedAt).getTime();
    return elapsedMs > meta.limitMinutes * 60 * 1000;
  });

  // Send desktop notification once per exceeded break session
  useEffect(() => {
    if (!isAdmin || exceededAgents.length === 0) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    for (const ag of exceededAgents) {
      const sessionKey = `${ag.id}:${ag.statusChangedAt}`;
      if (alertedRef.current.has(sessionKey)) continue;
      alertedRef.current.add(sessionKey);

      const meta = getStatusMeta(ag.availabilityStatus);
      const elapsed = formatElapsed(now - new Date(ag.statusChangedAt).getTime());

      new Notification('Agent Break Limit Exceeded', {
        body: `${ag.name} exceeded the ${meta.limitMinutes}m ${meta.label} limit (${elapsed} elapsed).`,
      });
    }
  }, [isAdmin, exceededAgents, now]);

  async function requestNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPermission(result);
  }

  if (!isAdmin) return null;
  if (exceededAgents.length === 0 && permission !== 'default') return null;

  return (
    <div className="space-y-2 border-b bg-muted/30 px-4 py-2.5 sm:px-6">
      {permission === 'default' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Enable desktop notifications to get automatic alerts when an agent exceeds break
            limits.
          </span>
          <Button size="sm" variant="outline" onClick={requestNotificationPermission}>
            Enable Desktop Alerts
          </Button>
        </div>
      )}

      {exceededAgents.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="font-semibold">Break Limit Exceeded:</span>
          <span>
            {exceededAgents
              .map((ag) => {
                const meta = getStatusMeta(ag.availabilityStatus);
                const elapsed = formatElapsed(now - new Date(ag.statusChangedAt).getTime());
                return `${ag.name} (${meta.label}: ${elapsed} / ${meta.limitMinutes}m limit)`;
              })
              .join(' • ')}
          </span>
        </div>
      )}
    </div>
  );
}
