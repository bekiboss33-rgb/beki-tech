import { CalendarSystem } from '../types/reminder';
import { formatEthiopianDate } from './ethiopianCalendar';

export function toDateTimeLocalValue(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function toTimeInputValue(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatScheduledDateTime(
  timestamp: number,
  now: number = Date.now(),
  calendarSystem: CalendarSystem = 'gregorian'
): string {
  const date = new Date(timestamp);
  const current = new Date(now);

  const isSameDay =
    date.getFullYear() === current.getFullYear() &&
    date.getMonth() === current.getMonth() &&
    date.getDate() === current.getDate();

  const tomorrow = new Date(current);
  tomorrow.setDate(current.getDate() + 1);
  const isTomorrow =
    date.getFullYear() === tomorrow.getFullYear() &&
    date.getMonth() === tomorrow.getMonth() &&
    date.getDate() === tomorrow.getDate();

  const timeStr = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (calendarSystem === 'ethiopian') {
    const ethDate = formatEthiopianDate(date);
    if (isSameDay) {
      return `Today (${ethDate}), ${timeStr}`;
    }
    if (isTomorrow) {
      return `Tomorrow (${ethDate}), ${timeStr}`;
    }
    return `${ethDate}, ${timeStr}`;
  }

  if (isSameDay) {
    return `Today, ${timeStr}`;
  }
  if (isTomorrow) {
    return `Tomorrow, ${timeStr}`;
  }

  const dateStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}

export function formatCountdown(scheduledAt: number, now: number): string {
  const diffMs = scheduledAt - now;
  if (diffMs <= 0) {
    return 'Due now';
  }

  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) {
    return `In ${totalSec}s`;
  }

  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return remSec > 0 ? `In ${totalMin}m ${remSec}s` : `In ${totalMin}m`;
  }

  const totalHours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHours < 24) {
    return remMin > 0 ? `In ${totalHours}h ${remMin}m` : `In ${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `In ${days}d ${remHours}h` : `In ${days}d`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
