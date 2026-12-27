import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { AGENT_STATUS_OPTIONS, formatElapsed, getStatusMeta } from '../lib/breakLimits.js';
import { Badge } from './ui/badge.jsx';
import { Select } from './ui/select.jsx';

export function AgentStatusControl() {
  const { user, updateAvailability } = useAuth();
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const currentStatus = user?.availabilityStatus || 'available';
  const isOnBreak = currentStatus !== 'available';
  const statusChangedAtMs = user?.statusChangedAt
    ? new Date(user.statusChangedAt).getTime()
    : now;

  useEffect(() => {
    if (!isOnBreak) return undefined;

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, [isOnBreak]);

  const activeMeta = getStatusMeta(currentStatus);
  const elapsedMs = now - statusChangedAtMs;
  const isExceeded =
    isOnBreak &&
    activeMeta.limitMinutes !== null &&
    elapsedMs > activeMeta.limitMinutes * 60 * 1000;

  async function handleChange(e) {
    const nextStatus = e.target.value;
    setSaving(true);
    try {
      await updateAvailability(nextStatus);
      setNow(Date.now());
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex items-center">
        <span
          className={`pointer-events-none absolute left-2.5 z-10 h-2 w-2 rounded-full ${activeMeta.dotClass}`}
          aria-hidden="true"
        />
        <Select
          aria-label="Agent availability status"
          disabled={saving}
          value={currentStatus}
          onChange={handleChange}
          className="h-8 w-36 pl-6 text-xs sm:w-40"
        >
          {AGENT_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
              {opt.limitMinutes ? ` (${opt.limitMinutes}m)` : ''}
            </option>
          ))}
        </Select>
      </div>

      {isOnBreak && (
        <Badge
          variant={isExceeded ? 'destructive' : 'secondary'}
          title={`Time in ${activeMeta.label}`}
          className="gap-1 font-mono text-xs tabular-nums"
        >
          <Clock className="h-3 w-3" />
          <span>
            {formatElapsed(elapsedMs)}
            {activeMeta.limitMinutes ? ` / ${activeMeta.limitMinutes}m` : ''}
          </span>
        </Badge>
      )}
    </div>
  );
}
