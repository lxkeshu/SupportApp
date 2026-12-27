import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Ticket as TicketIcon,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listTickets, respondAssignmentRequest } from '../api/tickets.js';
import { PriorityBadge, StatusBadge, TicketIdBadge } from '../components/TicketBadges.jsx';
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
import { Input } from '../components/ui/input.jsx';
import { useAuth } from '../hooks/useAuth.js';

const ROLE_DESCRIPTIONS = {
  agent:
    'Your personal ticket metrics, assigned tickets, and assignment requests.',
  admin:
    'Your personal ticket metrics, assigned tickets, and assignment requests.',
};

const ASSIGNED_TABS = [
  { id: 'all', label: 'All Assigned' },
  { id: 'to_me', label: 'Assigned to Me' },
  { id: 'by_me', label: 'Assigned by Me' },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignedTab, setAssignedTab] = useState('all');
  const [respondingId, setRespondingId] = useState(null);
  const [responseNotes, setResponseNotes] = useState({});
  const [actionError, setActionError] = useState('');

  const reloadTickets = useCallback(async () => {
    const data = await listTickets({ limit: 100 });
    setTickets(data.tickets || []);
  }, []);

  useEffect(() => {
    let active = true;

    listTickets({ limit: 100 })
      .then((data) => {
        if (!active) return;
        setTickets(data.tickets || []);
      })
      .catch(() => {
        // Non-blocking overview
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleRespond(ticketId, decision) {
    const note = (responseNotes[ticketId] || '').trim();
    if (decision === 'reject' && note.length < 2) {
      setActionError('Please enter a rejection note before rejecting an assignment request.');
      return;
    }

    setRespondingId(ticketId);
    setActionError('');
    try {
      await respondAssignmentRequest(ticketId, { decision, note });
      setResponseNotes((prev) => {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      });
      await reloadTickets();
    } catch (err) {
      setActionError(err.message || 'Failed to respond to assignment request.');
    } finally {
      setRespondingId(null);
    }
  }

  // Only logged-in user's tickets for dashboard stats & recent tickets
  const myTickets = tickets.filter((t) => t.assigneeId?.id === user.id);

  const totalCount = myTickets.length;
  const activeCount = myTickets.filter((t) => ['new', 'open'].includes(t.status)).length;
  const pendingCount = myTickets.filter((t) => t.status === 'pending').length;
  const resolvedCount = myTickets.filter((t) =>
    ['resolved', 'closed'].includes(t.status)
  ).length;

  const incomingRequests = tickets.filter(
    (t) =>
      t.assignmentRequest?.status === 'pending' &&
      t.assignmentRequest?.toAgentId?.id === user.id
  );

  const isAssignedToMeByOther = (t) =>
    t.assigneeId?.id === user.id &&
    Boolean(t.assignedById?.id) &&
    t.assignedById.id !== user.id;

  const isAssigningByMe = (t) =>
    (t.assignedById?.id === user.id &&
      Boolean(t.assigneeId?.id) &&
      t.assigneeId.id !== user.id) ||
    (t.assignmentRequest?.status === 'pending' &&
      t.assignmentRequest?.fromAgentId?.id === user.id);

  const assignedToMe = tickets.filter(isAssignedToMeByOther);
  const assignedByMe = tickets.filter(isAssigningByMe);
  const allAssignedForUser = tickets.filter(
    (t) => isAssignedToMeByOther(t) || isAssigningByMe(t)
  );

  const visibleAssignedTickets =
    assignedTab === 'to_me'
      ? assignedToMe
      : assignedTab === 'by_me'
        ? assignedByMe
        : allAssignedForUser;

  const tabCounts = {
    all: allAssignedForUser.length,
    to_me: assignedToMe.length,
    by_me: assignedByMe.length,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.name}</h1>
            <Badge variant="secondary" className="capitalize">
              {user.role}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[user.role]}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/tickets">
              <TicketIcon className="h-4 w-4" />
              All Tickets
            </Link>
          </Button>
          <Button asChild>
            <Link to="/tickets/new">
              <Plus className="h-4 w-4" />
              Create Ticket
            </Link>
          </Button>
        </div>
      </div>

      {/* Logged-in User Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              My Total Tickets
            </CardTitle>
            <TicketIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : totalCount}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              My New & Open
            </CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : activeCount}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              My Pending
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : pendingCount}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              My Resolved & Closed
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '—' : resolvedCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Incoming Assignment Requests */}
      {incomingRequests.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-muted-foreground" />
              <CardTitle>Incoming Assignment Requests ({incomingRequests.length})</CardTitle>
            </div>
            <CardDescription>
              Other agents have requested to assign these tickets to you. A note is required when
              rejecting.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {actionError && (
              <Alert variant="destructive">
                <AlertDescription>{actionError}</AlertDescription>
              </Alert>
            )}

            {incomingRequests.map((ticket) => (
              <div
                key={ticket.id}
                className="space-y-3 rounded-lg border bg-muted/30 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <TicketIdBadge ticket={ticket} />
                    <Link
                      to={`/tickets/${ticket.id}`}
                      className="truncate text-sm font-medium hover:underline"
                    >
                      {ticket.subject}
                    </Link>
                    <PriorityBadge priority={ticket.priority} />
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Requested by{' '}
                  <span className="font-medium text-foreground">
                    {ticket.assignmentRequest?.fromAgentId?.name || 'Agent'}
                  </span>
                  : &ldquo;{ticket.assignmentRequest?.note}&rdquo;
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={responseNotes[ticket.id] || ''}
                    onChange={(e) =>
                      setResponseNotes((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder="Add response note (required to reject)..."
                    className="flex-1"
                  />
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={respondingId === ticket.id}
                      onClick={() => handleRespond(ticket.id, 'accept')}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={respondingId === ticket.id}
                      onClick={() => handleRespond(ticket.id, 'reject')}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Assigned Tickets (assigned to me OR assigned by me) */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-muted-foreground" />
              <CardTitle>Assigned Tickets</CardTitle>
            </div>
            <CardDescription className="mt-1">
              Tickets assigned to you or tickets you assigned to another agent.
            </CardDescription>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ASSIGNED_TABS.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={assignedTab === tab.id ? 'default' : 'outline'}
                onClick={() => setAssignedTab(tab.id)}
              >
                {tab.label} ({loading ? '—' : tabCounts[tab.id]})
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading assigned tickets...</p>
          ) : visibleAssignedTickets.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm font-medium">No assigned tickets in this view.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tickets you are assigning to another agent or tickets another agent assigned to you
                appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y rounded-lg border">
              {visibleAssignedTickets.map((ticket) => {
                const isPendingOutgoing =
                  ticket.assignmentRequest?.status === 'pending' &&
                  ticket.assignmentRequest?.fromAgentId?.id === user.id;
                const isToMe = isAssignedToMeByOther(ticket);
                const directionLabel = isPendingOutgoing
                  ? 'Pending handoff'
                  : isToMe
                    ? 'Assigned to you'
                    : 'Assigned by you';

                return (
                  <li key={ticket.id}>
                    <Link
                      to={`/tickets/${ticket.id}`}
                      className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <TicketIdBadge ticket={ticket} />
                          <span className="truncate text-sm font-medium">{ticket.subject}</span>
                          <Badge variant="outline" className="text-xs">
                            {directionLabel}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {isPendingOutgoing ? (
                            <>
                              Requested to:{' '}
                              <span className="font-medium text-foreground">
                                {ticket.assignmentRequest?.toAgentId?.name || 'Agent'}
                              </span>
                            </>
                          ) : (
                            <>
                              Assigned to:{' '}
                              <span className="font-medium text-foreground">
                                {ticket.assigneeId?.name || 'Unassigned'}
                              </span>
                              {ticket.assignedById?.name && (
                                <>
                                  {' '}
                                  • Assigned by:{' '}
                                  <span className="font-medium text-foreground">
                                    {ticket.assignedById.name}
                                  </span>
                                </>
                              )}
                            </>
                          )}
                          {' • '}
                          {ticket.customerDetails?.clientName || 'Anonymous'}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={ticket.status} />
                        <PriorityBadge priority={ticket.priority} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* My Recent Tickets */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>My Recent Tickets</CardTitle>
            <CardDescription>Latest tickets currently assigned to you.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/tickets">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading recent tickets...</p>
          ) : myTickets.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm font-medium">No tickets assigned to you yet.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create a ticket to get started.
              </p>
            </div>
          ) : (
            <ul className="divide-y rounded-lg border">
              {myTickets.slice(0, 5).map((ticket) => (
                <li key={ticket.id}>
                  <Link
                    to={`/tickets/${ticket.id}`}
                    className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TicketIdBadge ticket={ticket} />
                        <p className="truncate text-sm font-medium">{ticket.subject}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {ticket.customerDetails?.name || 'Customer'} •{' '}
                        {ticket.customerDetails?.clientName || 'Anonymous'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ticket.status} />
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
