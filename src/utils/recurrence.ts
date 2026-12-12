import { RecurrenceRule } from '../types/reminder';

export const WEEKDAY_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 0, short: 'Sun', label: 'Sunday' },
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
];

export const DEFAULT_RECURRENCE: RecurrenceRule = {
  type: 'once',
};

export function isRecurringRule(rule?: RecurrenceRule): boolean {
  return Boolean(rule && rule.type !== 'once');
}

/**
 * Computes the next scheduled timestamp for a recurring reminder strictly after `referenceNow`.
 * Returns `null` when recurrence is 'once' or invalid.
 */
export function computeNextOccurrence(
  currentScheduledAt: number,
  rule?: RecurrenceRule,
  referenceNow: number = Date.now()
): number | null {
  if (!rule || rule.type === 'once') {
    return null;
  }

  const base = new Date(currentScheduledAt);

  if (rule.type === 'daily') {
    const next = new Date(base.getTime());
    do {
      next.setDate(next.getDate() + 1);
    } while (next.getTime() <= referenceNow);
    return next.getTime();
  }

  if (rule.type === 'weekly') {
    const next = new Date(base.getTime());
    do {
      next.setDate(next.getDate() + 7);
    } while (next.getTime() <= referenceNow);
    return next.getTime();
  }

  if (rule.type === 'custom') {
    if (rule.customMode === 'interval') {
      const value = Math.max(1, Math.floor(rule.intervalValue ?? 1));
      const unit = rule.intervalUnit ?? 'days';
      const next = new Date(base.getTime());

      if (unit === 'hours') {
        const stepMs = value * 3_600_000;
        let ts = next.getTime();
        do {
          ts += stepMs;
        } while (ts <= referenceNow);
        return ts;
      }

      do {
        next.setDate(next.getDate() + value);
      } while (next.getTime() <= referenceNow);
      return next.getTime();
    }

    // Default custom mode: specific days of the week
    const validDays = (rule.weekdays ?? [])
      .filter((d) => d >= 0 && d <= 6)
      .sort((a, b) => a - b);

    if (validDays.length === 0) {
      // Fallback to daily if no weekday selected
      const next = new Date(base.getTime());
      do {
        next.setDate(next.getDate() + 1);
      } while (next.getTime() <= referenceNow);
      return next.getTime();
    }

    const next = new Date(base.getTime());
    for (let guard = 0; guard < 400; guard++) {
      next.setDate(next.getDate() + 1);
      if (validDays.includes(next.getDay()) && next.getTime() > referenceNow) {
        return next.getTime();
      }
    }
  }

  return null;
}

export function formatRecurrenceLabel(rule?: RecurrenceRule): string | null {
  if (!rule || rule.type === 'once') return null;

  if (rule.type === 'daily') return 'Daily';
  if (rule.type === 'weekly') return 'Weekly';

  if (rule.type === 'custom') {
    if (rule.customMode === 'interval') {
      const val = Math.max(1, Math.floor(rule.intervalValue ?? 1));
      const unit = rule.intervalUnit ?? 'days';
      if (unit === 'hours') {
        return val === 1 ? 'Every hour' : `Every ${val} hours`;
      }
      return val === 1 ? 'Daily' : `Every ${val} days`;
    }

    const days = [...new Set(rule.weekdays ?? [])].sort((a, b) => a - b);
    if (days.length === 7) return 'Daily';
    if (days.length === 5 && days.join(',') === '1,2,3,4,5') return 'Weekdays';
    if (days.length === 2 && days.join(',') === '0,6') return 'Weekends';
    if (days.length === 0) return 'Custom';
    return days.map((d) => WEEKDAY_OPTIONS[d]?.short ?? '').join(', ');
  }

  return null;
}
