import { AlertTriangle, Clock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchAdminAgents, updateAdminAgent } from '../api/admin.js';
import { API_BASE } from '../api/client.js';
import { Alert, AlertDescription } from '../components/ui/alert.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.jsx';
import { formatElapsed, getStatusMeta } from '../lib/breakLimits.js';

export function AdminAgentsPage() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const loadAgents = useCallback(async () => {
    try {
      const data = await fetchAdminAgents();
      setAgents(data.agents || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load agents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const poll = () => {
      fetchAdminAgents()
        .then((data) => {
          if (!active) return;
          setAgents(data.agents || []);
          setError('');
        })
        .catch((err) => {
          if (!active) return;
          setError(err.message || 'Failed to load agents.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    poll();
    const pollId = setInterval(poll, 5000);
    const tickId = setInterval(() => setNow(Date.now()), 1000);

    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`${API_BASE}/api/admin/stream`, { withCredentials: true });
      es.addEventListener('agents_updated', poll);
    }

    return () => {
      active = false;
      clearInterval(pollId);
      clearInterval(tickId);
      es?.close();
    };
  }, []);

  async function handleToggleActive(agent) {
    try {
      await updateAdminAgent(agent.id, { isActive: !agent.isActive });
      await loadAgents();
    } catch (err) {
      setError(err.message || 'Failed to update agent.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agent Availability</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live agent status and break duration monitoring. Limits: Short Break 15m, Lunch 45m, Bio
          Break 5m; Training & Team Meeting have no limit.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Agents ({agents.length})</CardTitle>
          <CardDescription>
            Real-time presence updates every 5 seconds. Agents who log out or close their session
            automatically show as Offline.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading agents...</p>
          ) : agents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No agents registered yet.</p>
          ) : (
            <div className="divide-y rounded-lg border">
              {agents.map((ag) => {
                const meta = getStatusMeta(ag.availabilityStatus);
                const isOffline = ag.availabilityStatus === 'offline' || !ag.isOnline;
                const isBreak = !isOffline && ag.availabilityStatus !== 'available';
                const elapsedMs =
                  !isOffline && ag.statusChangedAt
                    ? now - new Date(ag.statusChangedAt).getTime()
                    : 0;
                const isExceeded =
                  ag.isActive &&
                  isBreak &&
                  meta.limitMinutes !== null &&
                  elapsedMs > meta.limitMinutes * 60 * 1000;

                return (
                  <div
                    key={ag.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{ag.name}</span>
                        <Badge variant={ag.isActive ? 'secondary' : 'outline'}>
                          {ag.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        {isExceeded && (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Over Limit
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{ag.email}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-1.5 text-xs">
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                        <span className="font-medium">{meta.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        {isOffline ? (
                          <span className="text-muted-foreground">Logged out</span>
                        ) : (
                          <>
                            <span
                              className={
                                isExceeded
                                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                                  : ''
                              }
                            >
                              {formatElapsed(elapsedMs)}
                            </span>
                            <span className="text-muted-foreground">
                              {meta.limitMinutes ? `/ ${meta.limitMinutes}m` : '(No limit)'}
                            </span>
                          </>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleActive(ag)}
                      >
                        {ag.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
