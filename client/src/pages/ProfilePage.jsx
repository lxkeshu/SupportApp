import { LogOut, Moon, Sun, Ticket as TicketIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listTickets } from '../api/tickets.js';
import { AgentStatusControl } from '../components/AgentStatusControl.jsx';
import { StatusBadge, TicketIdBadge } from '../components/TicketBadges.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.jsx';
import { Separator } from '../components/ui/separator.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [assignedTickets, setAssignedTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);

  useEffect(() => {
    let active = true;

    listTickets({ assignee: 'me', limit: 5 })
      .then((data) => {
        if (!active) return;
        setAssignedTickets(data.tickets || []);
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        if (active) setLoadingTickets(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          View your account details, display preferences, and assigned tickets.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>{user.name}</CardTitle>
            <CardDescription>{user.email}</CardDescription>
          </div>
          <Badge variant="secondary" className="capitalize">
            {user.role}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-6">
          <Separator />

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border bg-muted/40 p-4">
              <dt className="text-xs font-medium text-muted-foreground">Account Status</dt>
              <dd className="mt-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                {user.isActive ? 'Active' : 'Inactive'}
              </dd>
            </div>
            <div className="rounded-lg border bg-muted/40 p-4">
              <dt className="text-xs font-medium text-muted-foreground">Role</dt>
              <dd className="mt-1 text-sm font-medium capitalize">{user.role}</dd>
            </div>
            <div className="rounded-lg border bg-muted/40 p-4">
              <dt className="text-xs font-medium text-muted-foreground">User ID</dt>
              <dd className="mt-1 truncate font-mono text-xs text-muted-foreground">{user.id}</dd>
            </div>
          </dl>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Availability Status</p>
              <p className="text-xs text-muted-foreground">
                Set your current status or break type; elapsed break time is tracked automatically.
              </p>
            </div>
            <AgentStatusControl />
          </div>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Appearance</p>
              <p className="text-xs text-muted-foreground">
                Current theme: {isDark ? 'Night mode (Zinc)' : 'Light mode'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={toggleTheme}>
                {isDark ? (
                  <>
                    <Sun className="h-4 w-4 text-amber-400" />
                    Switch to Light Mode
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4" />
                    Switch to Night Mode
                  </>
                )}
              </Button>
              <Button variant="destructive" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Assigned to Me</CardTitle>
            <CardDescription>Recent tickets currently assigned to your account.</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/tickets">
              <TicketIcon className="h-4 w-4" />
              All Tickets
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loadingTickets ? (
            <p className="text-sm text-muted-foreground">Loading assigned tickets...</p>
          ) : assignedTickets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tickets are currently assigned to you.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {assignedTickets.map((t) => (
                <li key={t.id}>
                  <Link
                    to={`/tickets/${t.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <TicketIdBadge ticket={t} />
                      <span className="truncate font-medium">{t.subject}</span>
                    </div>
                    <StatusBadge status={t.status} />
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
