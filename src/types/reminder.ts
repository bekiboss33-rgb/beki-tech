export type ReminderMode = 'text' | 'voice';

export type ReminderStatus = 'upcoming' | 'completed';

export type DashboardFilter = 'all' | 'upcoming' | 'completed' | 'voice' | 'text';

export type BuiltInTextSoundId =
  | 'gentle-chime'
  | 'digital-beep'
  | 'crystal-bell'
  | 'urgent-pulse'
  | 'soft-marimba';

export type BuiltInRingtoneId =
  | 'modern-marimba'
  | 'classic-phone'
  | 'digital-ring'
  | 'warm-horizon';

/** Supports both built-in synthesized IDs and custom IndexedDB IDs ('custom_...') */
export type TextSoundId = BuiltInTextSoundId | `custom_${string}`;
export type RingtoneId = BuiltInRingtoneId | `custom_${string}`;

export type RepeatIntervalMin = 0 | 1 | 2 | 3 | 5 | 10;

export type RecurrenceType = 'once' | 'daily' | 'weekly' | 'custom';
export type CustomRecurrenceMode = 'days_of_week' | 'interval';
export type IntervalUnit = 'hours' | 'days';

export interface RecurrenceRule {
  type: RecurrenceType;
  customMode?: CustomRecurrenceMode;
  /** 0 = Sun, 1 = Mon, ..., 6 = Sat */
  weekdays?: number[];
  intervalValue?: number;
  intervalUnit?: IntervalUnit;
}

export type CalendarSystem = 'gregorian' | 'ethiopian';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface CustomSound {
  id: `custom_${string}`;
  name: string;
  kind: 'text' | 'ringtone';
  blob: Blob;
  mimeType: string;
  createdAt: number;
}

export interface Reminder {
  id: string;
  mode: ReminderMode;
  title: string;
  note: string;
  scheduledAt: number;
  createdAt: number;
  completedAt?: number;
  status: ReminderStatus;
  soundId?: TextSoundId;
  ringtoneId?: RingtoneId;
  /** Nagging auto-retry if missed / unanswered within 30s */
  repeatIntervalMin: RepeatIntervalMin;
  missedCount?: number;
  /** Recurring schedule rule (Once, Daily, Weekly, Custom) */
  recurrence?: RecurrenceRule;
  audioBlob?: Blob | null;
  audioDurationSec?: number;
  audioMimeType?: string;
}

export interface ActiveAlert {
  reminder: Reminder;
  isPreview: boolean;
  triggeredAt: number;
}
