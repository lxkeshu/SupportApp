export const AGENT_STATUS_OPTIONS = [
  { value: 'available', label: 'Available', dotClass: 'bg-emerald-500', limitMinutes: null },
  { value: 'short_break', label: 'Short Break', dotClass: 'bg-amber-500', limitMinutes: 15 },
  { value: 'lunch', label: 'Lunch', dotClass: 'bg-orange-500', limitMinutes: 45 },
  { value: 'bio_break', label: 'Bio Break', dotClass: 'bg-amber-500', limitMinutes: 5 },
  { value: 'training', label: 'Training', dotClass: 'bg-blue-500', limitMinutes: null },
  { value: 'team_meeting', label: 'Team Meeting', dotClass: 'bg-purple-500', limitMinutes: null },
];

export const OFFLINE_STATUS_META = {
  value: 'offline',
  label: 'Offline',
  dotClass: 'bg-zinc-400',
  limitMinutes: null,
};

export const BREAK_LIMIT_MINUTES = AGENT_STATUS_OPTIONS.reduce((acc, item) => {
  acc[item.value] = item.limitMinutes;
  return acc;
}, { offline: null });

export function getStatusMeta(status) {
  if (status === 'offline') return OFFLINE_STATUS_META;
  return AGENT_STATUS_OPTIONS.find((opt) => opt.value === status) || AGENT_STATUS_OPTIONS[0];
}

export function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}
