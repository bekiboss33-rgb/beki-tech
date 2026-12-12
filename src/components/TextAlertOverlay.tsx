import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Clock, Repeat, Volume2, X } from 'lucide-react';
import { ActiveAlert, CalendarSystem, CustomSound } from '../types/reminder';
import {
  getTextSoundName,
  playTextSound,
  stopTextSoundPreview,
} from '../utils/audioEngine';
import { formatScheduledDateTime } from '../utils/timeFormat';

interface TextAlertOverlayProps {
  alert: ActiveAlert;
  calendarSystem: CalendarSystem;
  customSounds: CustomSound[];
  onDismiss: () => void;
  onMissedTimeout?: () => void;
  onSnooze?: (minutes: number) => void;
}

const AUTO_MISS_SECONDS = 30;

export const TextAlertOverlay: React.FC<TextAlertOverlayProps> = ({
  alert,
  calendarSystem,
  customSounds,
  onDismiss,
  onMissedTimeout,
  onSnooze,
}) => {
  const { reminder, isPreview } = alert;
  const soundId = reminder.soundId ?? 'gentle-chime';
  const repeatMin = reminder.repeatIntervalMin ?? 0;
  const hasAutoRepeat = !isPreview && repeatMin > 0;

  const [autoMissLeft, setAutoMissLeft] = useState<number>(AUTO_MISS_SECONDS);
  const missedFiredRef = useRef(false);

  useEffect(() => {
    return () => {
      stopTextSoundPreview();
    };
  }, []);

  // 30-second unanswered countdown for auto-repeat nagging reminders
  useEffect(() => {
    if (!hasAutoRepeat) return;

    const id = window.setInterval(() => {
      setAutoMissLeft((prev) => {
        const next = prev - 1;
        if (next === 15) {
          playTextSound(soundId, customSounds);
        }
        if (next <= 0) {
          window.clearInterval(id);
          if (!missedFiredRef.current) {
            missedFiredRef.current = true;
            stopTextSoundPreview();
            onMissedTimeout?.();
          }
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [hasAutoRepeat, soundId, customSounds, onMissedTimeout]);

  const progressPct = hasAutoRepeat ? (autoMissLeft / AUTO_MISS_SECONDS) * 100 : 0;

  const handleDismissClick = () => {
    stopTextSoundPreview();
    onDismiss();
  };

  return (
    <div
      role="alertdialog"
      aria-modal="false"
      aria-label="Text Reminder Alert"
      className="fixed inset-x-4 top-4 sm:inset-x-auto sm:right-6 sm:top-6 z-50 sm:w-[420px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161C29] p-5 shadow-2xl shadow-slate-900/15 dark:shadow-black/50"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400">
          <BellRing className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {isPreview
                ? 'Test Text Alert'
                : reminder.missedCount && reminder.missedCount > 0
                ? `Text Reminder · Retry #${reminder.missedCount}`
                : 'Text Reminder'}
            </p>
            <button
              type="button"
              onClick={handleDismissClick}
              className="flex h-8 w-8 -mr-1.5 -mt-1.5 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              aria-label="Dismiss reminder alert"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-1.5 text-base font-medium leading-snug text-slate-900 dark:text-slate-100 break-words">
            {reminder.note}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {formatScheduledDateTime(reminder.scheduledAt, Date.now(), calendarSystem)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{getTextSoundName(soundId, customSounds)}</span>
          </div>
        </div>
      </div>

      {hasAutoRepeat && (
        <div className="mt-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
            <span className="flex items-center gap-1.5 font-medium">
              <Repeat className="h-3.5 w-3.5 shrink-0" />
              <span>Repeats in {repeatMin}m if not dismissed</span>
            </span>
            <span className="font-mono tabular-nums font-semibold">
              {autoMissLeft}s
            </span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/60">
            <div
              className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-[width] duration-1000 linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => playTextSound(soundId, customSounds)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Replay</span>
        </button>

        {!isPreview && onSnooze && (
          <button
            type="button"
            onClick={() => {
              stopTextSoundPreview();
              onSnooze(5);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Snooze 5m</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDismissClick}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
};
