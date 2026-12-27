import { ArrowRight, Mail, Plus, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAgents, fetchClients, listTickets, syncGmailInbox } from '../api/tickets.js';
import { PriorityBadge, StatusBadge, TicketIdBadge } from '../components/TicketBadges.jsx';
import { Alert, AlertDescription } from '../components/ui/alert.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select } from '../components/ui/select.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useNotifications } from '../hooks/useNotifications.js';

const STATUS_OPTIONS = ['', 'new', 'open', 'pending', 'resolved', 'closed'];
const DATE_RANGE_OPTIONS = [
  { value: '', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 Days' },
  { value: 'custom', label: 'Custom Range' },
];

export function TicketsPage() {
  const { user } = useAuth();
  const { hasUnreadGmail, refreshInboxStatus, refreshNotifications } = useNotifications();

  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [agents, setAgents] = useState([]);
  const [clients, setClients] = useState([]);

  // Default to logged-in agent's tickets; user can switch to 'all' to view all tickets
  const [assignee, setAssignee] = useState(() => user?.id || 'me');
  const [status, setStatus] = useState('');
  const [client, setClient] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncingGmail, setSyncingGmail] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchAgents(), fetchClients()])
      .then(([agentsRes, clientsRes]) => {
        if (!active) return;
        setAgents(agentsRes.agents || []);
        setClients(clientsRes.clients || []);
      })
      .catch(() => {
        // Non-blocking lookup
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    listTickets({
      assignee,
      status,
      client,
      dateRange,
      ...(dateRange === 'custom' ? { startDate, endDate } : {}),
      q,
      page,
    })
      .then((data) => {
        if (!active) return;
        setTickets(data.tickets || []);
        setPagination(data.pagination);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load tickets.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assignee, status, client, dateRange, startDate, endDate, q, page]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setQ(searchInput.trim());
  }

  function handleResetFilters() {
    setLoading(true);
    setAssignee(user?.id || 'me');
    setStatus('');
    setClient('');
    setDateRange('');
    setStartDate('');
    setEndDate('');
    setSearchInput('');
    setQ('');
    setPage(1);
  }

  async function handleSyncGmail() {
    setSyncingGmail(true);
    setSyncMessage('');
    setError('');
    try {
      const summary = await syncGmailInbox();
      setSyncMessage(
        `Gmail synced: ${summary.created} new ticket(s), ${summary.replied} customer repl(ies).`
      );
      setLoading(true);
      const data = await listTickets({
        assignee,
        status,
        client,
        dateRange,
        ...(dateRange === 'custom' ? { startDate, endDate } : {}),
        q,
        page,
      });
      setTickets(data.tickets || []);
      setPagination(data.pagination);
      await Promise.all([refreshInboxStatus(), refreshNotifications()]);
    } catch (err) {
      setError(err.message || 'Failed to sync Gmail inbox.');
    } finally {
      setSyncingGmail(false);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">All Tickets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Showing your assigned tickets by default. Switch the Agent filter to All Agents to view
            every ticket.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={syncingGmail}
            onClick={handleSyncGmail}
            className="relative"
          >
            <Mail className="h-4 w-4" />
            <span>{syncingGmail ? 'Syncing Gmail...' : 'Sync Gmail Inbox'}</span>
            {hasUnreadGmail && (
              <span
                aria-label="Unread emails in Gmail inbox"
                className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-background"
              />
            )}
          </Button>
          <Button asChild>
            <Link to="/tickets/new">
              <Plus className="h-4 w-4" />
              Create Ticket
            </Link>
          </Button>
        </div>
      </div>

      {syncMessage && (
        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{syncMessage}</p>
      )}

      {/* Ticket ID Search + Dropdown Filters */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search by Ticket ID"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by Ticket ID (e.g. TKT-0001)..."
                className="pl-9 font-mono text-sm"
              />
            </div>
            <Button type="submit" variant="outline">
              Search Ticket ID
            </Button>
            <Button type="button" variant="ghost" onClick={handleResetFilters}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="filter-agent" className="text-xs text-muted-foreground">
                Agent
              </Label>
              <Select
                id="filter-agent"
                value={assignee}
                onChange={(e) => {
                  setLoading(true);
                  setAssignee(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Agents</option>
                {agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name}
                    {ag.id === user?.id ? ' (You)' : ''}
                  </option>
                ))}
                <option value="unassigned">Unassigned</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
                Status
              </Label>
              <Select
                id="filter-status"
                value={status}
                onChange={(e) => {
                  setLoading(true);
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="capitalize"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt || 'all'} value={opt}>
                    {opt ? opt : 'All Statuses'}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-client" className="text-xs text-muted-foreground">
                Client
              </Label>
              <Select
                id="filter-client"
                value={client}
                onChange={(e) => {
                  setLoading(true);
                  setClient(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="anonymous">Anonymous</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-date" className="text-xs text-muted-foreground">
                Date Range
              </Label>
              <Select
                id="filter-date"
                value={dateRange}
                onChange={(e) => {
                  setLoading(true);
                  const val = e.target.value;
                  setDateRange(val);
                  if (val !== 'custom') {
                    setStartDate('');
                    setEndDate('');
                  }
                  setPage(1);
                }}
              >
                {DATE_RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {dateRange === 'custom' && (
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="filter-start-date" className="text-xs text-muted-foreground">
                  From Date
                </Label>
                <Input
                  id="filter-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setLoading(true);
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="filter-end-date" className="text-xs text-muted-foreground">
                  To Date
                </Label>
                <Input
                  id="filter-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setLoading(true);
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium">No tickets match the selected filters.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try switching Agent to &ldquo;All Agents&rdquo; or resetting filters.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  to={`/tickets/${ticket.id}`}
                  className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TicketIdBadge ticket={ticket} />
                      {ticket.source === 'email' && (
                        <Badge variant="secondary" className="text-[11px]">
                          Email
                        </Badge>
                      )}
                      <span className="truncate font-medium">{ticket.subject}</span>
                      <StatusBadge status={ticket.status} />
                      <PriorityBadge priority={ticket.priority} />
                      {ticket.customerDetails?.clientName && (
                        <Badge variant="outline" className="text-xs">
                          {ticket.customerDetails.clientName}
                        </Badge>
                      )}
                      {ticket.assignmentRequest?.status === 'pending' && (
                        <Badge className="border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200">
                          Transfer Pending
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {ticket.customerDetails?.name
                        ? `Customer: ${ticket.customerDetails.name} (${ticket.customerDetails.email}) • `
                        : ''}
                      Created {new Date(ticket.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      {ticket.assigneeId?.name ? `Agent: ${ticket.assigneeId.name}` : 'Unassigned'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      View <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} tickets)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
