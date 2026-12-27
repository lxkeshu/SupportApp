import { Award, CheckCircle2, Clock, ExternalLink, Ticket as TicketIcon, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchAdminInsights } from '../api/admin.js';
import { API_BASE } from '../api/client.js';
import { StatusBadge, TicketIdBadge } from '../components/TicketBadges.jsx';
import { Alert, AlertDescription } from '../components/ui/alert.jsx';
import { Badge } from '../components/ui/badge.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.jsx';
import { getStatusMeta } from '../lib/breakLimits.js';

const PLATFORMS = [
  { key: 'g2', label: 'G2' },
  { key: 'capterra', label: 'Capterra' },
  { key: 'google', label: 'Google' },
  { key: 'social', label: 'Social' },
];

export function AdminInsightsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadInsights = () => {
      fetchAdminInsights()
        .then((res) => {
          if (!active) return;
          setData(res);
          setError('');
        })
        .catch((err) => {
          if (!active) return;
          setError(err.message || 'Failed to load insights.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    loadInsights();
    const pollId = setInterval(loadInsights, 10000);

    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`${API_BASE}/api/admin/stream`, { withCredentials: true });
      es.addEventListener('agents_updated', loadInsights);
    }

    return () => {
      active = false;
      clearInterval(pollId);
      es?.close();
    };
  }, []);

  const ticketTotals = data?.tickets || { total: 0, byStatus: {}, byPriority: {} };
  const resolvedTotal =
    (ticketTotals.byStatus?.resolved || 0) + (ticketTotals.byStatus?.closed || 0);
  const activeTotal =
    (ticketTotals.byStatus?.new || 0) +
    (ticketTotals.byStatus?.open || 0) +
    (ticketTotals.byStatus?.pending || 0);
  const resolutionRate =
    ticketTotals.total > 0 ? Math.round((resolvedTotal / ticketTotals.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Insights & Performance</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Organization-wide ticket metrics, customer review links, and agent performance.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Tickets
            </CardTitle>
            <TicketIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : ticketTotals.total}</div>
            <p className="mt-1 text-xs text-muted-foreground">{activeTotal} active in queue</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Resolved / Closed
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : resolvedTotal}</div>
            <p className="mt-1 text-xs text-muted-foreground">{resolutionRate}% resolution rate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Reviews Collected
            </CardTitle>
            <Award className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : data?.reviews?.total || 0}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Across {data?.reviews?.recent?.length || 0} tickets
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Agents
            </CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading
                ? '—'
                : (data?.agentPerformance || []).filter((a) => a.isActive).length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {(data?.agentPerformance || []).length} total registered
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status & Priority Breakdown + Review Platforms */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tickets by Status & Priority</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-medium text-muted-foreground">By Status</p>
              {['new', 'open', 'pending', 'resolved', 'closed'].map((s) => (
                <div
                  key={s}
                  className="flex items-center justify-between rounded border px-3 py-1.5 capitalize"
                >
                  <span>{s}</span>
                  <span className="font-semibold">{ticketTotals.byStatus?.[s] || 0}</span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-medium text-muted-foreground">By Priority</p>
              {['urgent', 'high', 'medium', 'low'].map((p) => (
                <div
                  key={p}
                  className="flex items-center justify-between rounded border px-3 py-1.5 capitalize"
                >
                  <span>{p}</span>
                  <span className="font-semibold">{ticketTotals.byPriority?.[p] || 0}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reviews by Platform</CardTitle>
            <CardDescription>Total links collected per review channel.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            {PLATFORMS.map(({ key, label }) => (
              <div key={key} className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-bold">
                  {loading ? '—' : data?.reviews?.byPlatform?.[key] || 0}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Agent Performance Table */}
      <Card>
        <CardHeader>
          <CardTitle>Agent Performance</CardTitle>
          <CardDescription>
            Workload, resolution rate, average first response time, and reviews collected per agent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading performance metrics...</p>
          ) : (data?.agentPerformance || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No agents found.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Agent</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Assigned</th>
                    <th className="px-4 py-3 font-medium">Open</th>
                    <th className="px-4 py-3 font-medium">Resolved</th>
                    <th className="px-4 py-3 font-medium">Resolution %</th>
                    <th className="px-4 py-3 font-medium">Avg First Reply</th>
                    <th className="px-4 py-3 font-medium">Reviews</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.agentPerformance.map((ag) => {
                    const meta = getStatusMeta(ag.availabilityStatus);
                    return (
                      <tr key={ag.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <p className="font-medium">{ag.name}</p>
                          <p className="text-xs text-muted-foreground">{ag.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium">{ag.assignedCount}</td>
                        <td className="px-4 py-3">{ag.openCount}</td>
                        <td className="px-4 py-3">{ag.resolvedCount}</td>
                        <td className="px-4 py-3">{ag.resolutionRate}%</td>
                        <td className="px-4 py-3">
                          {ag.avgFirstResponseMinutes !== null ? (
                            <span className="inline-flex items-center gap-1 text-xs">
                              <Clock className="h-3 w-3 text-muted-foreground" />
                              {ag.avgFirstResponseMinutes}m
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">{ag.reviewsCollected}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Reviews */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Collected Reviews</CardTitle>
        </CardHeader>
        <CardContent>
          {(data?.reviews?.recent || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No review links recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {data.reviews.recent.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TicketIdBadge ticket={item} />
                      <span className="truncate text-sm font-medium">{item.subject}</span>
                      <StatusBadge status={item.status} />
                      <Badge variant="outline">{item.clientName}</Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PLATFORMS.map(({ key, label }) => {
                      const url = item.reviews?.[key];
                      if (!url) return null;
                      return (
                        <a
                          key={key}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2.5 py-1 text-xs font-medium hover:bg-accent"
                        >
                          {label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
