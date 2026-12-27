import { Badge } from './ui/badge.jsx';

const STATUS_STYLES = {
  new: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  open: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  pending:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  resolved:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  closed:
    'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400',
};

const PRIORITY_STYLES = {
  low: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  medium:
    'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  high: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  urgent:
    'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

export function TicketIdBadge({ ticket }) {
  const displayId = ticket?.ticketNumber || ticket?.id?.slice(-6)?.toUpperCase() || 'TKT';
  return (
    <Badge
      variant="outline"
      className="font-mono text-[11px] font-semibold tracking-tight text-foreground"
    >
      {displayId}
    </Badge>
  );
}

export function StatusBadge({ status }) {
  return <Badge className={`capitalize ${STATUS_STYLES[status] || STATUS_STYLES.new}`}>{status}</Badge>;
}

export function PriorityBadge({ priority }) {
  return (
    <Badge className={`capitalize ${PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium}`}>
      {priority}
    </Badge>
  );
}
