import { LogOut, Menu, Moon, Sun } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { AgentStatusControl } from './AgentStatusControl.jsx';
import { getNavItems } from './navItems.js';
import { NotificationBell } from './NotificationBell.jsx';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';

const ROLE_STYLES = {
  admin:
    'border-purple-200 bg-purple-100 text-purple-800 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  agent:
    'border-blue-200 bg-blue-100 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
};

function getPageTitle(pathname, role) {
  if (pathname.startsWith('/tickets/') && pathname !== '/tickets/new') {
    return 'Ticket Detail';
  }
  const match = getNavItems(role).find((item) => item.to === pathname);
  return match ? match.label : 'We Support';
}

export function Navbar({ onOpenSidebar }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const pageTitle = user ? getPageTitle(location.pathname, user.role) : 'We Support';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        {user ? (
          <>
            <Button
              variant="outline"
              size="icon"
              onClick={onOpenSidebar}
              className="lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <h2 className="text-sm font-semibold tracking-tight sm:text-base">{pageTitle}</h2>
          </>
        ) : (
          <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              WS
            </span>
            <span>We Support</span>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {user ? (
          <>
            {user.role === 'agent' && (
              <>
                <AgentStatusControl />
                <NotificationBell />
              </>
            )}

            <div className="hidden items-center gap-2 text-sm md:flex">
              {user.role === 'admin' ? (
                <span className="font-medium text-foreground">{user.name}</span>
              ) : (
                <Link to="/profile" className="font-medium text-foreground hover:underline">
                  {user.name}
                </Link>
              )}
              <Badge className={`capitalize ${ROLE_STYLES[user.role] || ''}`}>{user.role}</Badge>
            </div>

            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/register">Create account</Link>
            </Button>
          </div>
        )}

        <Button
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to night mode'}
          title={isDark ? 'Light mode' : 'Night mode'}
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}
