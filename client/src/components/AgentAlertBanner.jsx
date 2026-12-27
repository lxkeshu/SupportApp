import { BellRing, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications.js';
import { Button } from './ui/button.jsx';

export function AgentAlertBanner() {
  const { liveAlert, dismissAlert, markRead } = useNotifications();

  if (!liveAlert) return null;

  async function handleOpenTicket() {
    if (!liveAlert.read) {
      await markRead(liveAlert.id);
    }
    dismissAlert();
  }

  return (
    <div className="border-b bg-muted/40 px-4 py-2.5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-3.5 py-2 text-xs shadow-xs">
        <div className="flex items-center gap-2.5">
          <BellRing className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <div>
            <span className="font-semibold text-foreground">{liveAlert.title}: </span>
            <span className="text-muted-foreground">{liveAlert.message}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {liveAlert.ticketId && (
            <Button size="sm" variant="outline" className="h-7 text-xs" asChild>
              <Link to={`/tickets/${liveAlert.ticketId}`} onClick={handleOpenTicket}>
                View Ticket
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={dismissAlert}
            aria-label="Dismiss alert"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
