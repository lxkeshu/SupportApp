import { env } from '../config/env.js';

const MS_PER_HOUR = 60 * 60 * 1000;

export function getSlaTargetHours(priority, slaHours = env.slaHours) {
  return slaHours[priority] ?? slaHours.medium ?? 8;
}

/**
 * Compute calendar-hour first-response due timestamp for a ticket priority.
 */
export function computeFirstResponseDueAt(priority, fromDate = new Date(), slaHours = env.slaHours) {
  const base = fromDate instanceof Date ? fromDate : new Date(fromDate);
  const hours = getSlaTargetHours(priority, slaHours);
  return new Date(base.getTime() + hours * MS_PER_HOUR);
}
