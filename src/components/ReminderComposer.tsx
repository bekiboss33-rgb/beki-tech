import React, { useEffect, useState } from 'react';
import {
  MessageSquareText,
  PhoneCall,
  CalendarClock,
  Plus,
  Repeat,
  RefreshCw,
  Layers,
  X,
} from 'lucide-react';
import {
  CalendarSystem,
  CustomRecurrenceMode,
  CustomSound,
  IntervalUnit,
  RecurrenceRule,
  RecurrenceType,
  Reminder,
  ReminderMode,
  RepeatIntervalMin,
  RingtoneId,
  TextSoundId,
} from '../types/reminder';
import { RecordedAudio, VoiceRecorder } from './VoiceRecorder';
import { SoundPicker } from './SoundPicker';
import {
  formatScheduledDateTime,
  toDateTimeLocalValue,
  toTimeInputValue,
} from '../utils/timeFormat';
import {
  ETHIOPIAN_MONTHS,
  ethiopianToGregorianDate,
  getDaysInEthiopianMonth,
  gregorianToEthiopian,
} from '../utils/ethiopianCalendar';
import {
  formatRecurrenceLabel,
  WEEKDAY_OPTIONS,
} from '../utils/recurrence';
import {
  REPEAT_INTERVAL_OPTIONS,
  RINGTONE_OPTIONS,
  stopRingtone,
  TEXT_SOUND_OPTIONS,
  unlockAudioEngine,
} from '../utils/audioEngine';

interface ReminderComposerProps {
  onCreateBatch: (reminders: Reminder[]) => Promise<void>;
  activeMode: ReminderMode;
  onModeChange: (mode: ReminderMode) => void;
  calendarSystem: CalendarSystem;
  customSounds: CustomSound[];
  onUploadCustomSound: (sound: CustomSound) => Promise<void>;
  onDeleteCustomSound: (id: string) => Promise<void>;
  defaultRepeatInterval: RepeatIntervalMin;
  onDefaultRepeatChange: (interval: RepeatIntervalMin) => void;
  defaultTextSound: TextSoundId;
  onDefaultTextSoundChange: (sound: TextSoundId) => void;
  defaultRingtone: RingtoneId;
  onDefaultRingtoneChange: (ringtone: RingtoneId) => void;
}

interface QuickPreset {
  label: string;
  computeTarget: () => number;
}

const QUICK_PRESETS: QuickPreset[] = [
  { label: '+15s', computeTarget: () => Date.now() + 15_000 },
  { label: '+1m', computeTarget: () => Date.now() + 60_000 },
  { label: '+5m', computeTarget: () => Date.now() + 5 * 60_000 },
  { label: '+30m', computeTarget: () => Date.now() + 30 * 60_000 },
  {
    label: 'Tomorrow 9 AM',
    computeTarget: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d.getTime();
    },
  },
];

export const ReminderComposer: React.FC<ReminderComposerProps> = ({
  onCreateBatch,
  activeMode,
  onModeChange,
  calendarSystem,
  customSounds,
  onUploadCustomSound,
  onDeleteCustomSound,
  defaultRepeatInterval,
  onDefaultRepeatChange,
  defaultTextSound,
  onDefaultTextSoundChange,
  defaultRingtone,
  onDefaultRingtoneChange,
}) => {
  const defaultTarget = () => Date.now() + 5 * 60_000;

  const [note, setNote] = useState('');
  const [voiceTitle, setVoiceTitle] = useState('');
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudio | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const [selectedSound, setSelectedSound] = useState<TextSoundId>(defaultTextSound);
  const [selectedRingtone, setSelectedRingtone] = useState<RingtoneId>(defaultRingtone);
  const [repeatInterval, setRepeatInterval] = useState<RepeatIntervalMin>(defaultRepeatInterval);

  // Schedule recurrence state
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('once');
  const [customRecurrenceMode, setCustomRecurrenceMode] =
    useState<CustomRecurrenceMode>('days_of_week');
  const [customWeekdays, setCustomWeekdays] = useState<number[]>([1, 3, 5]); // Mon, Wed, Fri
  const [customIntervalValue, setCustomIntervalValue] = useState<number>(2);
  const [customIntervalUnit, setCustomIntervalUnit] = useState<IntervalUnit>('days');

  // Date & time state (unified timestamp + synced Gregorian/Ethiopian controls)
  const [scheduledMs, setScheduledMs] = useState<number>(defaultTarget);
  const [dateTimeInput, setDateTimeInput] = useState<string>(() =>
    toDateTimeLocalValue(defaultTarget())
  );
  const [ethYear, setEthYear] = useState<number>(() => gregorianToEthiopian(new Date(defaultTarget())).year);
  const [ethMonth, setEthMonth] = useState<number>(() => gregorianToEthiopian(new Date(defaultTarget())).month);
  const [ethDay, setEthDay] = useState<number>(() => gregorianToEthiopian(new Date(defaultTarget())).day);
  const [ethTimeInput, setEthTimeInput] = useState<string>(() => toTimeInputValue(defaultTarget()));
  const [activePresetLabel, setActivePresetLabel] = useState<string | null>('+5m');

  // Batch creation queue
  const [batchQueue, setBatchQueue] = useState<Reminder[]>([]);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setRepeatInterval(defaultRepeatInterval);
  }, [defaultRepeatInterval]);

  const syncAllDateInputsFromTimestamp = (ts: number) => {
    setScheduledMs(ts);
    setDateTimeInput(toDateTimeLocalValue(ts));
    const d = new Date(ts);
    const eth = gregorianToEthiopian(d);
    setEthYear(eth.year);
    setEthMonth(eth.month);
    setEthDay(eth.day);
    setEthTimeInput(toTimeInputValue(ts));
  };

  const handlePresetClick = (preset: QuickPreset) => {
    unlockAudioEngine();
    const target = preset.computeTarget();
    syncAllDateInputsFromTimestamp(target);
    setActivePresetLabel(preset.label);
    setFormError(null);
  };

  const handleGregorianDateTimeChange = (value: string) => {
    setDateTimeInput(value);
    setActivePresetLabel(null);
    setFormError(null);
    if (value) {
      const parsed = new Date(value).getTime();
      if (!Number.isNaN(parsed)) {
        syncAllDateInputsFromTimestamp(parsed);
      }
    }
  };

  const applyEthiopianParts = (
    nextYear: number,
    nextMonth: number,
    nextDay: number,
    nextTime: string
  ) => {
    const maxDay = getDaysInEthiopianMonth(nextYear, nextMonth);
    const safeDay = Math.max(1, Math.min(nextDay, maxDay));
    setEthYear(nextYear);
    setEthMonth(nextMonth);
    setEthDay(safeDay);
    setEthTimeInput(nextTime);
    setActivePresetLabel(null);
    setFormError(null);

    const [hStr, mStr] = nextTime.split(':');
    const hours = Number.parseInt(hStr ?? '9', 10) || 0;
    const minutes = Number.parseInt(mStr ?? '0', 10) || 0;
    const gregDate = ethiopianToGregorianDate(nextYear, nextMonth, safeDay, hours, minutes, 0);
    setScheduledMs(gregDate.getTime());
    setDateTimeInput(toDateTimeLocalValue(gregDate.getTime()));
  };

  const toggleWeekday = (day: number) => {
    setCustomWeekdays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
    setFormError(null);
  };

  const buildCurrentRecurrenceRule = (): RecurrenceRule => {
    if (recurrenceType === 'once') return { type: 'once' };
    if (recurrenceType === 'daily') return { type: 'daily' };
    if (recurrenceType === 'weekly') return { type: 'weekly' };

    if (customRecurrenceMode === 'interval') {
      return {
        type: 'custom',
        customMode: 'interval',
        intervalValue: Math.max(1, Math.floor(customIntervalValue || 1)),
        intervalUnit: customIntervalUnit,
      };
    }

    return {
      type: 'custom',
      customMode: 'days_of_week',
      weekdays: customWeekdays,
    };
  };

  const isDraftPopulated =
    activeMode === 'text' ? note.trim().length > 0 : recordedAudio !== null;

  const buildDraftReminder = (): { reminder?: Reminder; error?: string } => {
    if (isRecording) {
      return { error: 'Stop your voice recording before adding or scheduling.' };
    }

    if (activeMode === 'text' && !note.trim()) {
      return { error: 'Write a reminder note before scheduling.' };
    }

    if (activeMode === 'voice' && !recordedAudio) {
      return { error: 'Record a voice note (or upload an audio clip) first.' };
    }

    if (
      recurrenceType === 'custom' &&
      customRecurrenceMode === 'days_of_week' &&
      customWeekdays.length === 0
    ) {
      return { error: 'Select at least one day of the week for custom recurrence.' };
    }

    let finalTimestamp = scheduledMs;
    if (!activePresetLabel && calendarSystem === 'gregorian' && dateTimeInput) {
      const parsed = new Date(dateTimeInput).getTime();
      if (!Number.isNaN(parsed)) {
        finalTimestamp = parsed;
      }
    }

    if (finalTimestamp <= Date.now() - 5_000) {
      return { error: 'Choose a future date and time.' };
    }

    const reminder: Reminder = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `rem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      mode: activeMode,
      title:
        activeMode === 'text'
          ? note.trim().slice(0, 72)
          : voiceTitle.trim() || 'Voice Note Reminder',
      note:
        activeMode === 'text'
          ? note.trim()
          : voiceTitle.trim() || 'Recorded voice call reminder',
      scheduledAt: finalTimestamp,
      createdAt: Date.now(),
      status: 'upcoming',
      soundId: activeMode === 'text' ? selectedSound : undefined,
      ringtoneId: activeMode === 'voice' ? selectedRingtone : undefined,
      repeatIntervalMin: repeatInterval,
      missedCount: 0,
      recurrence: buildCurrentRecurrenceRule(),
      audioBlob: activeMode === 'voice' ? recordedAudio?.blob ?? null : null,
      audioDurationSec: activeMode === 'voice' ? recordedAudio?.durationSec : undefined,
      audioMimeType: activeMode === 'voice' ? recordedAudio?.mimeType : undefined,
    };

    return { reminder };
  };

  const resetDraftFields = () => {
    setNote('');
    setVoiceTitle('');
    setRecordedAudio(null);
    const nextDefault = Date.now() + 5 * 60_000;
    syncAllDateInputsFromTimestamp(nextDefault);
    setActivePresetLabel('+5m');
    setRepeatInterval(defaultRepeatInterval);
    setRecurrenceType('once');
  };

  const handleAddToBatch = () => {
    unlockAudioEngine();
    stopRingtone();
    setFormError(null);

    const { reminder, error } = buildDraftReminder();
    if (error || !reminder) {
      setFormError(error ?? 'Complete the reminder fields first.');
      return;
    }

    setBatchQueue((prev) => [...prev, reminder]);
    resetDraftFields();
  };

  const handleRemoveFromBatch = (id: string) => {
    setBatchQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioEngine();
    stopRingtone();
    setFormError(null);

    const toSave: Reminder[] = [...batchQueue];

    if (batchQueue.length === 0 || isDraftPopulated) {
      const { reminder, error } = buildDraftReminder();
      if (error || !reminder) {
        setFormError(error ?? 'Complete the reminder fields first.');
        return;
      }
      toSave.push(reminder);
    }

    if (toSave.length === 0) {
      setFormError('Add at least one reminder before scheduling.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateBatch(toSave);
      setBatchQueue([]);
      resetDraftFields();
    } catch {
      setFormError('Could not save reminders to local storage. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentEthBaseYear = gregorianToEthiopian(new Date()).year;
  const ethYearOptions = Array.from({ length: 12 }, (_, i) => currentEthBaseYear - 1 + i);
  const ethDaysCount = getDaysInEthiopianMonth(ethYear, ethMonth);
  const ethDayOptions = Array.from({ length: ethDaysCount }, (_, i) => i + 1);

  const formattedExactTime = new Date(scheduledMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: activePresetLabel === '+15s' ? '2-digit' : undefined,
  });

  const totalToScheduleCount =
    batchQueue.length + (isDraftPopulated ? 1 : 0);

  return (
    <section
      aria-label="Create new reminder"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          New Reminder
        </h2>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {formattedExactTime}
        </span>
      </div>

      {/* Mode Segmented Switch */}
      <div
        role="tablist"
        aria-label="Reminder alert mode"
        className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'text'}
          onClick={() => {
            unlockAudioEngine();
            stopRingtone();
            onModeChange('text');
            setFormError(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
            activeMode === 'text'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <MessageSquareText className="h-4 w-4 shrink-0" />
          <span>Text Alert</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'voice'}
          onClick={() => {
            unlockAudioEngine();
            stopRingtone();
            onModeChange('voice');
            setFormError(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
            activeMode === 'voice'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <PhoneCall className="h-4 w-4 shrink-0" />
          <span>Voice Call</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        {activeMode === 'text' ? (
          <>
            <div>
              <label
                htmlFor="reminder-note"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Reminder note
              </label>
              <textarea
                id="reminder-note"
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setFormError(null);
                }}
                placeholder="What would you like to be reminded about?"
                className="mt-2 w-full resize-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
              />
            </div>

            <SoundPicker
              label="Notification sound"
              kind="text"
              options={TEXT_SOUND_OPTIONS}
              customSounds={customSounds}
              selectedId={selectedSound}
              onSelect={(id) => {
                setSelectedSound(id);
                onDefaultTextSoundChange(id);
              }}
              onUploadCustomSound={onUploadCustomSound}
              onDeleteCustomSound={onDeleteCustomSound}
            />
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                Voice message
              </span>
              <VoiceRecorder
                value={recordedAudio}
                onChange={(audio) => {
                  setRecordedAudio(audio);
                  setFormError(null);
                }}
                onRecordingStateChange={setIsRecording}
              />
            </div>

            <div>
              <label
                htmlFor="voice-title"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Label <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </label>
              <input
                id="voice-title"
                type="text"
                value={voiceTitle}
                onChange={(e) => setVoiceTitle(e.target.value)}
                placeholder="e.g., Check oven, Take evening walk"
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
              />
            </div>

            <SoundPicker
              label="Incoming ringtone"
              kind="ringtone"
              options={RINGTONE_OPTIONS}
              customSounds={customSounds}
              selectedId={selectedRingtone}
              onSelect={(id) => {
                setSelectedRingtone(id);
                onDefaultRingtoneChange(id);
              }}
              onUploadCustomSound={onUploadCustomSound}
              onDeleteCustomSound={onDeleteCustomSound}
            />
          </div>
        )}

        {/* Date & Time Selection (Gregorian or Ethiopian) */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={calendarSystem === 'gregorian' ? 'reminder-datetime' : 'eth-month'}
              className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              <CalendarClock className="h-4 w-4 text-slate-400" />
              <span>Schedule date &amp; time</span>
            </label>
            {calendarSystem === 'ethiopian' && (
              <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Ethiopian Calendar
              </span>
            )}
          </div>

          {calendarSystem === 'gregorian' ? (
            <input
              id="reminder-datetime"
              type="datetime-local"
              value={dateTimeInput}
              onChange={(e) => handleGregorianDateTimeChange(e.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            />
          ) : (
            <div className="mt-2 space-y-2.5">
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-6">
                  <label htmlFor="eth-month" className="sr-only">
                    Ethiopian Month
                  </label>
                  <select
                    id="eth-month"
                    value={ethMonth}
                    onChange={(e) =>
                      applyEthiopianParts(
                        ethYear,
                        Number(e.target.value),
                        ethDay,
                        ethTimeInput
                      )
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <option key={m.number} value={m.number}>
                        {m.english} ({m.amharic})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-3">
                  <label htmlFor="eth-day" className="sr-only">
                    Ethiopian Day
                  </label>
                  <select
                    id="eth-day"
                    value={ethDay}
                    onChange={(e) =>
                      applyEthiopianParts(
                        ethYear,
                        ethMonth,
                        Number(e.target.value),
                        ethTimeInput
                      )
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {ethDayOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-3">
                  <label htmlFor="eth-year" className="sr-only">
                    Ethiopian Year
                  </label>
                  <select
                    id="eth-year"
                    value={ethYear}
                    onChange={(e) =>
                      applyEthiopianParts(
                        Number(e.target.value),
                        ethMonth,
                        ethDay,
                        ethTimeInput
                      )
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {ethYearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="eth-time"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0"
                >
                  Time
                </label>
                <input
                  id="eth-time"
                  type="time"
                  value={ethTimeInput}
                  onChange={(e) =>
                    applyEthiopianParts(ethYear, ethMonth, ethDay, e.target.value)
                  }
                  className="h-11 flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 dark:[color-scheme:dark] focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_PRESETS.map((preset) => {
              const isSelected = activePresetLabel === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Schedule Repeat (Recurrence) */}
        <div>
          <label
            htmlFor="schedule-repeat"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            <RefreshCw className="h-4 w-4 text-slate-400" />
            <span>Schedule repeat</span>
          </label>

          <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            {(
              [
                { id: 'once', label: 'Once' },
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => {
              const active = recurrenceType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRecurrenceType(opt.id);
                    setFormError(null);
                  }}
                  className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {recurrenceType === 'custom' && (
            <div className="mt-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-0.5">
                <button
                  type="button"
                  onClick={() => setCustomRecurrenceMode('days_of_week')}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    customRecurrenceMode === 'days_of_week'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Days of week
                </button>
                <button
                  type="button"
                  onClick={() => setCustomRecurrenceMode('interval')}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    customRecurrenceMode === 'interval'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Every N days / hrs
                </button>
              </div>

              {customRecurrenceMode === 'days_of_week' ? (
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAY_OPTIONS.map((w) => {
                    const selected = customWeekdays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        onClick={() => toggleWeekday(w.day)}
                        aria-pressed={selected}
                        aria-label={w.label}
                        className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
                    Every
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customIntervalValue}
                    onChange={(e) =>
                      setCustomIntervalValue(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="h-10 w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                  <select
                    value={customIntervalUnit}
                    onChange={(e) =>
                      setCustomIntervalUnit(e.target.value as IntervalUnit)
                    }
                    className="h-10 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="days">Day(s)</option>
                    <option value="hours">Hour(s)</option>
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auto-Repeat / Nagging Reminder Selector */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="repeat-interval"
              className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              <Repeat className="h-4 w-4 text-slate-400" />
              <span>Repeat if missed / unanswered</span>
            </label>

            {repeatInterval !== defaultRepeatInterval && (
              <button
                type="button"
                onClick={() => onDefaultRepeatChange(repeatInterval)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Save as default
              </button>
            )}
          </div>

          <select
            id="repeat-interval"
            value={repeatInterval}
            onChange={(e) =>
              setRepeatInterval(Number(e.target.value) as RepeatIntervalMin)
            }
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          >
            {REPEAT_INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {repeatInterval > 0
              ? `If unanswered after 30s, silences and re-alerts every ${repeatInterval} min until dismissed or answered.`
              : 'Alerts once at the scheduled time without auto-repeating.'}
          </p>
        </div>

        {/* Batch Queue Preview */}
        {batchQueue.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Batch queue ({batchQueue.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setBatchQueue([])}
                className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                Clear queue
              </button>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {batchQueue.map((item) => {
                const recLabel = formatRecurrenceLabel(item.recurrence);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          item.mode === 'voice'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {item.mode === 'voice' ? (
                          <PhoneCall className="h-3.5 w-3.5" />
                        ) : (
                          <MessageSquareText className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.mode === 'voice' ? item.title : item.note}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                          {formatScheduledDateTime(item.scheduledAt, Date.now(), calendarSystem)}
                          {recLabel ? ` · ${recLabel}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveFromBatch(item.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-rose-600 transition-colors"
                      aria-label={`Remove ${item.title} from batch`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {formError && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {formError}
          </p>
        )}

        {/* Action Buttons: Add Another Item (Batch) + Schedule (All) */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={isSubmitting || isRecording}
            onClick={handleAddToBatch}
            className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Add Another Item</span>
          </button>

          <button
            type="submit"
            disabled={isSubmitting || isRecording}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99] transition-all whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>
              {isSubmitting
                ? 'Saving...'
                : batchQueue.length > 0
                ? `Schedule All Reminders (${totalToScheduleCount})`
                : activeMode === 'text'
                ? 'Schedule Text Reminder'
                : 'Schedule Voice Call'}
            </span>
          </button>
        </div>
      </form>
    </section>
  );
};
