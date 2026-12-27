import { Award, CheckCircle2, ExternalLink, Ticket as TicketIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listTickets } from '../api/tickets.js';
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

const PLATFORMS = [
  { key: 'g2', label: 'G2' },
  { key: 'capterra', label: 'Capterra' },
  { key: 'google', label: 'Google' },
  { key: 'social', label: 'Social' },
];

export function ReviewsPage() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    listTickets({ limit: 100 })
      .then((data) => {
        if (!active) return;
        setTickets(data.tickets || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load performance data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const totalTickets = tickets.length;
  const resolvedCount = tickets.filter((t) =>
    ['resolved', 'closed'].includes(t.status)
  ).length;
  const openCount = tickets.filter((t) =>
    ['new', 'open', 'pending'].includes(t.status)
  ).length;
  const resolutionRate = totalTickets > 0 ? Math.round((resolvedCount / totalTickets) * 100) : 0;

  const platformCounts = PLATFORMS.reduce((acc, p) => {
    acc[p.key] = tickets.filter((t) => Boolean(t.reviews?.[p.key])).length;
    return acc;
  }, {});

  const totalReviewLinks = Object.values(platformCounts).reduce((sum, n) => sum + n, 0);

  const ticketsWithReviews = tickets.filter((t) =>
    PLATFORMS.some((p) => Boolean(t.reviews?.[p.key]))
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reviews & Performance</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track ticket resolution performance and collected customer review links across platforms.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Performance Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Tickets
            </CardTitle>
            <TicketIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : totalTickets}</div>
            <p className="mt-1 text-xs text-muted-foreground">{openCount} active in queue</p>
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
            <div className="text-2xl font-bold">{loading ? '—' : resolvedCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {resolutionRate}% resolution rate
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Review Links Collected
            </CardTitle>
            <Award className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : totalReviewLinks}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Across {ticketsWithReviews.length} tickets
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              By Platform
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-xs">
            {PLATFORMS.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between rounded border px-2 py-1">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-semibold">{loading ? '—' : platformCounts[key]}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Collected Review Links */}
      <Card>
        <CardHeader>
          <CardTitle>Collected Reviews</CardTitle>
          <CardDescription>
            Tickets with external review links (G2, Capterra, Google, or Social).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading reviews...</p>
          ) : ticketsWithReviews.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm font-medium">No review links recorded yet.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add G2, Capterra, Google, or Social links when creating or updating a ticket.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {ticketsWithReviews.map((ticket) => (
                <div
                  key={ticket.id}
                  className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TicketIdBadge ticket={ticket} />
                      <Link
                        to={`/tickets/${ticket.id}`}
                        className="truncate font-medium hover:underline"
                      >
                        {ticket.subject}
                      </Link>
                      <StatusBadge status={ticket.status} />
                      {ticket.customerDetails?.clientName && (
                        <Badge variant="outline">{ticket.customerDetails.clientName}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Customer: {ticket.customerDetails?.name || '—'} • Updated{' '}
                      {new Date(ticket.updatedAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PLATFORMS.map(({ key, label }) => {
                      const url = ticket.reviews?.[key];
                      if (!url) return null;
                      return (
                        <a
                          key={key}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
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
