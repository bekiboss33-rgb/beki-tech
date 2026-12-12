import React from 'react';
import {
  MessageSquareText,
  PhoneCall,
  Play,
  Check,
  RotateCcw,
  Trash2,
  Repeat,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { CalendarSystem, CustomSound, Reminder } from '../types/reminder';
import {
  formatCountdown,
  formatDuration,
  formatScheduledDateTime,
} from '../utils/timeFormat';
import {
  getRepeatShortLabel,
  getRingtoneName,
  getTextSoundName,
} from '../utils/audioEngine';
import { formatRecurrenceLabel } from '../utils/recurrence';

interface ReminderCardProps {
  reminder: Reminder;
  now: number;
  calendarSystem: CalendarSystem;
  customSounds: CustomSound[];
  onPreview: (reminder: Reminder) => void;
  onToggleStatus: (reminder: Reminder) => void;
  onDelete: (id: string) => void;
}

export const ReminderCard: React.FC<ReminderCardProps> = ({
  reminder,
  now,
  calendarSystem,
  customSounds,
  onPreview,
  onToggleStatus,
  onDelete,
}) => {
  const isCompleted = reminder.status === 'completed';
  const isVoice = reminder.mode === 'voice';
  const soundLabel = isVoice
    ? getRingtoneName(reminder.ringtoneId, customSounds)
    : getTextSoundName(reminder.soundId, customSounds);
  const repeatLabel = getRepeatShortLabel(reminder.repeatIntervalMin);
  const recurrenceLabel = formatRecurrenceLabel(reminder.recurrence);

  return (
    <article
      className={`group flex flex-col gap-3.5 rounded-2xl border p-4 sm:p-5 transition-colors ${
        isCompleted
          ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-[#10141D]'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822]'
      }`}
    >
      <div className="flex items-start gap-3.5">
        {/* Mode Icon */}
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            isCompleted
              ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              : isVoice
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400'
          }`}
          aria-hidden="true"
        >
          {isVoice ? (
            <PhoneCall className="h-5 w-5" />
          ) : (
            <MessageSquareText className="h-5 w-5" />
          )}
        </div>

        {/* Title & Clean Unboxed Metadata */}
        <div className="min-w-0 flex-1">
          <p
            className={`text-[15px] font-medium leading-snug break-words ${
              isCompleted
                ? 'text-slate-500 dark:text-slate-400 line-through'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {isVoice ? reminder.title : reminder.note}
          </p>

          {/* Primary Schedule Row */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span
              className={`font-semibold ${
                isCompleted
                  ? 'text-slate-500 dark:text-slate-400'
                  : isVoice
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-blue-700 dark:text-blue-400'
              }`}
            >
              {isVoice ? 'Voice Call' : 'Text Alert'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatScheduledDateTime(reminder.scheduledAt, now, calendarSystem)}
            </span>

            {!isCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                  {formatCountdown(reminder.scheduledAt, now)}
                </span>
              </>
            )}

            {isVoice && reminder.audioDurationSec !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDuration(reminder.audioDurationSec)}
                </span>
              </>
            )}

            {isCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span>Completed</span>
              </>
            )}
          </div>

          {/* Secondary Audio, Recurrence & Missed Retry Row */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Volume2 className="h-3 w-3 shrink-0 opacity-75" />
              <span>{soundLabel}</span>
            </span>

            {recurrenceLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400">
                  <RefreshCw className="h-3 w-3 shrink-0" />
                  <span>{recurrenceLabel}</span>
                </span>
              </>
            )}

            {repeatLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                  <Repeat className="h-3 w-3 shrink-0" />
                  <span>{repeatLabel}</span>
                </span>
              </>
            )}

            {!isCompleted && reminder.missedCount && reminder.missedCount > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                  Missed ×{reminder.missedCount}
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Action Controls (Large >=44px Touch Targets) */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-3">
        <button
          type="button"
          onClick={() => onPreview(reminder)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800/90 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          {isVoice ? (
            <PhoneCall className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Play className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 fill-current" />
          )}
          <span>Test Alert</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleStatus(reminder)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            aria-label={isCompleted ? 'Restore reminder' : 'Mark reminder as completed'}
            title={isCompleted ? 'Restore to upcoming' : 'Mark completed'}
          >
            {isCompleted ? (
              <>
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Restore</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Done</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onDelete(reminder.id)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            aria-label="Delete reminder"
            title="Delete reminder"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
};
