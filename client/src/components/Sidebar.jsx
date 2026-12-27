import { X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { cn } from '../lib/utils.js';
import { getNavItems } from './navItems.js';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';

export function Sidebar({ open = false, onClose }) {
  const { user } = useAuth();
  const { unreadCount, hasUnreadGmail } = useNotifications();
  const navItems = getNavItems(user?.role);
  const homePath = user?.role === 'admin' ? '/admin/insights' : '/';
  const showTicketsDot = unreadCount > 0 || hasUnreadGmail;

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card text-card-foreground transition-transform duration-200 lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-4">
          <Link
            to={homePath}
            onClick={onClose}
            className="flex items-center gap-2.5 font-semibold tracking-tight"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              WS
            </span>
            <span>We Support</span>
          </Link>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-secondary text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {to === '/tickets' && showTicketsDot && (
                <span
                  aria-label="New ticket activity"
                  className="h-2 w-2 shrink-0 rounded-full bg-rose-600"
                />
              )}
            </NavLink>
          ))}
        </nav>

        {user && (
          <div className="border-t p-3">
            {user.role === 'admin' ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 capitalize">
                  {user.role}
                </Badge>
              </div>
            ) : (
              <Link
                to="/profile"
                onClick={onClose}
                className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 transition-colors hover:bg-accent"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 capitalize">
                  {user.role}
                </Badge>
              </Link>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
