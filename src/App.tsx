import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  MessageSquareText,
  PhoneCall,
  PlusCircle,
  Repeat,
  Settings,
  Trash2,
} from 'lucide-react';
import {
  ActiveAlert,
  CalendarSystem,
  CustomSound,
  DashboardFilter,
  Reminder,
  ReminderMode,
  RepeatIntervalMin,
  RingtoneId,
  TextSoundId,
  ThemePreference,
} from './types/reminder';
import {
  deleteCustomSound,
  deleteMultipleReminders,
  deleteReminder,
  getAllCustomSounds,
  getAllReminders,
  saveCustomSound,
  saveMultipleReminders,
  saveReminder,
} from './db/indexedDb';
import {
  getNotificationStatus,
  NotificationStatus,
  playTextSound,
  requestNotificationPermission,
  showBrowserNotification,
  unlockAudioEngine,
} from './utils/audioEngine';
import { computeNextOccurrence, isRecurringRule } from './utils/recurrence';
import { formatScheduledDateTime } from './utils/timeFormat';
import { isPinLockEnabled } from './utils/pinLock';
import { ReminderComposer } from './components/ReminderComposer';
import { ReminderCard } from './components/ReminderCard';
import { IncomingCallOverlay } from './components/IncomingCallOverlay';
import { TextAlertOverlay } from './components/TextAlertOverlay';
import { SettingsModal } from './components/SettingsModal';
import { PinLockScreen } from './components/PinLockScreen';

type MobileTab = 'create' | 'upcoming' | 'completed';

interface QueuedAlertItem extends ActiveAlert {
  acknowledged?: boolean;
}

const THEME_PREF_KEY = 'ringnote_theme_pref';
const LEGACY_THEME_KEY = 'ringnote_theme';
const CALENDAR_SYSTEM_KEY = 'ringnote_calendar_system';
const DEFAULT_REPEAT_KEY = 'ringnote_default_repeat';
const DEFAULT_TEXT_SOUND_KEY = 'ringnote_default_text_sound';
const DEFAULT_RINGTONE_KEY = 'ringnote_default_ringtone';

function getInitialThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  const saved = window.localStorage.getItem(THEME_PREF_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
  if (legacy === 'light' || legacy === 'dark') return legacy;
  return 'system';
}

function getInitialCalendarSystem(): CalendarSystem {
  if (typeof window === 'undefined') return 'gregorian';
  const saved = window.localStorage.getItem(CALENDAR_SYSTEM_KEY);
  return saved === 'ethiopian' ? 'ethiopian' : 'gregorian';
}

function getInitialDefaultRepeat(): RepeatIntervalMin {
  if (typeof window === 'undefined') return 2;
  const raw = Number(window.localStorage.getItem(DEFAULT_REPEAT_KEY));
  if ([0, 1, 2, 3, 5, 10].includes(raw)) {
    return raw as RepeatIntervalMin;
  }
  return 2;
}

function getInitialTextSound(): TextSoundId {
  if (typeof window === 'undefined') return 'gentle-chime';
  const saved = window.localStorage.getItem(DEFAULT_TEXT_SOUND_KEY);
  return (saved as TextSoundId) || 'gentle-chime';
}

function getInitialRingtone(): RingtoneId {
  if (typeof window === 'undefined') return 'modern-marimba';
  const saved = window.localStorage.getItem(DEFAULT_RINGTONE_KEY);
  return (saved as RingtoneId) || 'modern-marimba';
}

export default function App() {
  const [themePreference, setThemePreference] = useState<ThemePreference>(
    getInitialThemePreference
  );
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>(
    getInitialCalendarSystem
  );
  const [pinEnabled, setPinEnabled] = useState<boolean>(() => isPinLockEnabled());
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => isPinLockEnabled());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [defaultRepeatInterval, setDefaultRepeatInterval] = useState<RepeatIntervalMin>(
    getInitialDefaultRepeat
  );
  const [defaultTextSound, setDefaultTextSound] = useState<TextSoundId>(getInitialTextSound);
  const [defaultRingtone, setDefaultRingtone] = useState<RingtoneId>(getInitialRingtone);

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [customSounds, setCustomSounds] = useState<CustomSound[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [composerMode, setComposerMode] = useState<ReminderMode>('text');
  const [filter, setFilter] = useState<DashboardFilter>('upcoming');
  const [mobileTab, setMobileTab] = useState<MobileTab>('upcoming');

  const [now, setNow] = useState<number>(() => Date.now());
  const [alertQueue, setAlertQueue] = useState<QueuedAlertItem[]>([]);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>(() =>
    getNotificationStatus()
  );
  const [dismissedNotifPrompt, setDismissedNotifPrompt] = useState(false);

  const triggeredIdsRef = useRef<Set<string>>(new Set());
  const remindersRef = useRef<Reminder[]>([]);
  remindersRef.current = reminders;
  const customSoundsRef = useRef<CustomSound[]>([]);
  customSoundsRef.current = customSounds;

  // Apply Light / Dark / System theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    window.localStorage.setItem(THEME_PREF_KEY, themePreference);

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const shouldBeDark =
        themePreference === 'dark' ||
        (themePreference === 'system' && mediaQuery.matches);
      if (shouldBeDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();

    if (themePreference === 'system') {
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }
    return undefined;
  }, [themePreference]);

  // Persist Calendar System choice
  const handleCalendarSystemChange = (system: CalendarSystem) => {
    setCalendarSystem(system);
    window.localStorage.setItem(CALENDAR_SYSTEM_KEY, system);
  };

  // Unlock Web Audio API on first user pointer/key gesture
  useEffect(() => {
    const unlock = () => unlockAudioEngine();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Auto-hide transient status notice
  useEffect(() => {
    if (!statusNotice) return;
    const id = window.setTimeout(() => setStatusNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [statusNotice]);

  // Load persisted reminders and custom uploaded sounds from IndexedDB
  useEffect(() => {
    let cancelled = false;
    Promise.all([getAllReminders(), getAllCustomSounds()])
      .then(([loadedReminders, loadedSounds]) => {
        if (cancelled) return;
        const normalized = loadedReminders.map((r) => ({
          ...r,
          repeatIntervalMin: (r.repeatIntervalMin ?? 0) as RepeatIntervalMin,
          recurrence: r.recurrence ?? { type: 'once' as const },
        }));
        setReminders(normalized);
        setCustomSounds(loadedSounds);
        setStorageError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setStorageError('Unable to load data from IndexedDB in this browser context.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDefaultRepeatChange = (interval: RepeatIntervalMin) => {
    setDefaultRepeatInterval(interval);
    window.localStorage.setItem(DEFAULT_REPEAT_KEY, String(interval));
  };

  const handleDefaultTextSoundChange = (sound: TextSoundId) => {
    setDefaultTextSound(sound);
    window.localStorage.setItem(DEFAULT_TEXT_SOUND_KEY, sound);
  };

  const handleDefaultRingtoneChange = (ringtone: RingtoneId) => {
    setDefaultRingtone(ringtone);
    window.localStorage.setItem(DEFAULT_RINGTONE_KEY, ringtone);
  };

  const handleUploadCustomSound = async (sound: CustomSound) => {
    await saveCustomSound(sound);
    setCustomSounds((prev) => [...prev, sound]);
  };

  const handleDeleteCustomSound = async (id: string) => {
    await deleteCustomSound(id);
    setCustomSounds((prev) => prev.filter((s) => s.id !== id));
    if (defaultTextSound === id) {
      handleDefaultTextSoundChange('gentle-chime');
    }
    if (defaultRingtone === id) {
      handleDefaultRingtoneChange('modern-marimba');
    }
  };

  const triggerAlert = useCallback((reminder: Reminder, isPreview: boolean) => {
    const active: QueuedAlertItem = {
      reminder,
      isPreview,
      triggeredAt: Date.now(),
      acknowledged: false,
    };

    if (reminder.mode === 'text') {
      playTextSound(reminder.soundId ?? 'gentle-chime', customSoundsRef.current);
      showBrowserNotification(
        isPreview ? 'Beki Note Test Alert' : 'Beki Note Reminder',
        reminder.note
      );
    } else {
      showBrowserNotification('Reminder Call', reminder.title);
    }

    setAlertQueue((prev) => {
      if (isPreview) {
        return [active, ...prev];
      }
      if (prev.some((item) => item.reminder.id === reminder.id && !item.isPreview)) {
        return prev;
      }
      return [...prev, active];
    });
  }, []);

  // 1-second precision clock & reminder scheduler (runs even while PIN locked!)
  useEffect(() => {
    const tick = () => {
      const currentNow = Date.now();
      setNow(currentNow);

      const dueReminders = remindersRef.current.filter(
        (r) =>
          r.status === 'upcoming' &&
          r.scheduledAt <= currentNow &&
          !triggeredIdsRef.current.has(r.id)
      );

      if (dueReminders.length === 0) return;

      dueReminders.forEach((due) => {
        triggeredIdsRef.current.add(due.id);
        const keepPendingForResolution =
          due.repeatIntervalMin > 0 || isRecurringRule(due.recurrence);

        if (keepPendingForResolution) {
          triggerAlert(due, false);
        } else {
          const completedReminder: Reminder = {
            ...due,
            status: 'completed',
            completedAt: currentNow,
          };
          setReminders((prev) =>
            prev.map((item) => (item.id === due.id ? completedReminder : item))
          );
          saveReminder(completedReminder).catch(() => {});
          triggerAlert(completedReminder, false);
        }
      });
    };

    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [triggerAlert]);

  const handleCreateBatch = async (newReminders: Reminder[]) => {
    await saveMultipleReminders(newReminders);
    newReminders.forEach((r) => triggeredIdsRef.current.delete(r.id));
    setReminders((prev) => [...newReminders, ...prev]);
    setFilter('upcoming');
    setMobileTab('upcoming');

    if (newReminders.length > 1) {
      setStatusNotice(`Scheduled ${newReminders.length} reminders together.`);
    }
  };

  const handlePreviewReminder = (reminder: Reminder) => {
    unlockAudioEngine();
    triggerAlert(reminder, true);
  };

  const handleToggleStatus = async (reminder: Reminder) => {
    unlockAudioEngine();
    const isCurrentlyCompleted = reminder.status === 'completed';

    let updated: Reminder;
    if (isCurrentlyCompleted) {
      const nextTime =
        reminder.scheduledAt <= Date.now() + 10_000
          ? Date.now() + 5 * 60_000
          : reminder.scheduledAt;
      updated = {
        ...reminder,
        status: 'upcoming',
        scheduledAt: nextTime,
        completedAt: undefined,
        missedCount: 0,
      };
      triggeredIdsRef.current.delete(reminder.id);
    } else {
      updated = {
        ...reminder,
        status: 'completed',
        completedAt: Date.now(),
      };
      triggeredIdsRef.current.add(reminder.id);
    }

    setReminders((prev) => prev.map((r) => (r.id === reminder.id ? updated : r)));
    await saveReminder(updated).catch(() => {});
  };

  const handleDeleteReminder = async (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    triggeredIdsRef.current.delete(id);
    setAlertQueue((prev) => prev.filter((a) => a.reminder.id !== id));
    await deleteReminder(id).catch(() => {});
  };

  const handleClearCompleted = async () => {
    const completedIds = reminders
      .filter((r) => r.status === 'completed')
      .map((r) => r.id);
    if (completedIds.length === 0) return;

    setReminders((prev) => prev.filter((r) => r.status !== 'completed'));
    await deleteMultipleReminders(completedIds).catch(() => {});
  };

  /**
   * Resolves a triggered reminder when explicitly Answered or Dismissed:
   * - If Daily / Weekly / Custom recurring, automatically schedules its next occurrence.
   * - Otherwise marks it completed.
   */
  const finalizeTriggeredReminder = useCallback(
    async (reminder: Reminder) => {
      const nextOccurrence = computeNextOccurrence(
        reminder.scheduledAt,
        reminder.recurrence,
        Date.now()
      );

      if (nextOccurrence !== null) {
        const rescheduled: Reminder = {
          ...reminder,
          status: 'upcoming',
          scheduledAt: nextOccurrence,
          completedAt: undefined,
          missedCount: 0,
        };
        triggeredIdsRef.current.delete(rescheduled.id);
        setReminders((prev) =>
          prev.map((r) => (r.id === rescheduled.id ? rescheduled : r))
        );
        await saveReminder(rescheduled).catch(() => {});
        setStatusNotice(
          `Next occurrence of "${rescheduled.title}" scheduled for ${formatScheduledDateTime(
            nextOccurrence,
            Date.now(),
            calendarSystem
          )}.`
        );
      } else {
        const completed: Reminder = {
          ...reminder,
          status: 'completed',
          completedAt: Date.now(),
        };
        triggeredIdsRef.current.add(completed.id);
        setReminders((prev) =>
          prev.map((r) => (r.id === completed.id ? completed : r))
        );
        await saveReminder(completed).catch(() => {});
      }
    },
    [calendarSystem]
  );

  const handleAcknowledgeActiveAlert = useCallback(() => {
    const current = alertQueue[0];
    if (!current || current.isPreview || current.acknowledged) return;

    setAlertQueue((prev) =>
      prev.map((item, idx) => (idx === 0 ? { ...item, acknowledged: true } : item))
    );
    finalizeTriggeredReminder(current.reminder);
  }, [alertQueue, finalizeTriggeredReminder]);

  const handleDismissActiveAlert = useCallback(() => {
    const current = alertQueue[0];
    if (current && !current.isPreview && !current.acknowledged) {
      finalizeTriggeredReminder(current.reminder);
    }
    setAlertQueue((prev) => prev.slice(1));
  }, [alertQueue, finalizeTriggeredReminder]);

  const handleMissedTimeout = useCallback(async () => {
    const current = alertQueue[0];
    if (!current || current.isPreview) return;

    const intervalMin = current.reminder.repeatIntervalMin;
    if (!intervalMin || intervalMin <= 0) {
      setAlertQueue((prev) => prev.slice(1));
      return;
    }

    const nextScheduledAt = Date.now() + intervalMin * 60_000;
    const nextMissedCount = (current.reminder.missedCount ?? 0) + 1;
    const rescheduled: Reminder = {
      ...current.reminder,
      status: 'upcoming',
      scheduledAt: nextScheduledAt,
      completedAt: undefined,
      missedCount: nextMissedCount,
    };

    triggeredIdsRef.current.delete(rescheduled.id);
    setReminders((prev) => prev.map((r) => (r.id === rescheduled.id ? rescheduled : r)));
    setAlertQueue((prev) => prev.slice(1));
    await saveReminder(rescheduled).catch(() => {});

    setStatusNotice(
      `"${rescheduled.title}" went unanswered — scheduled to alert again in ${intervalMin} min.`
    );
  }, [alertQueue]);

  const handleSnoozeActiveAlert = async (minutes: number) => {
    const current = alertQueue[0];
    if (!current) return;

    const snoozed: Reminder = {
      ...current.reminder,
      status: 'upcoming',
      scheduledAt: Date.now() + minutes * 60_000,
      completedAt: undefined,
    };

    triggeredIdsRef.current.delete(snoozed.id);
    setReminders((prev) => prev.map((r) => (r.id === snoozed.id ? snoozed : r)));
    await saveReminder(snoozed).catch(() => {});
    setAlertQueue((prev) => prev.slice(1));
  };

  const handleEnableNotifications = async () => {
    unlockAudioEngine();
    const status = await requestNotificationPermission();
    setNotificationStatus(status);
  };

  const counts = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    let voice = 0;
    let text = 0;

    for (const r of reminders) {
      if (r.status === 'upcoming') upcoming++;
      else completed++;
      if (r.mode === 'voice') voice++;
      else text++;
    }
    return { total: reminders.length, upcoming, completed, voice, text };
  }, [reminders]);

  const sortedAndFiltered = useMemo(() => {
    const list = reminders.filter((r) => {
      if (filter === 'upcoming') return r.status === 'upcoming';
      if (filter === 'completed') return r.status === 'completed';
      if (filter === 'voice') return r.mode === 'voice';
      if (filter === 'text') return r.mode === 'text';
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'upcoming' ? -1 : 1;
      }
      if (a.status === 'upcoming') {
        return a.scheduledAt - b.scheduledAt;
      }
      return (b.completedAt ?? b.scheduledAt) - (a.completedAt ?? a.scheduledAt);
    });
  }, [reminders, filter]);

  const activeAlert = alertQueue[0] ?? null;

  const navItems: { id: DashboardFilter; label: string }[] = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'completed', label: 'Completed' },
    { id: 'voice', label: 'Voice Calls' },
    { id: 'all', label: 'All' },
  ];

  const handleSelectFilter = (next: DashboardFilter) => {
    setFilter(next);
    if (next === 'completed') setMobileTab('completed');
    else setMobileTab('upcoming');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100 transition-colors">
      {/* Top Bar (Strict 3-zone contract: Brand — Nav Links — Settings action) */}
      <header className="md:sticky md:top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleSelectFilter('upcoming');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Beki Note
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Reminder views"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectFilter(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 underline decoration-2 underline-offset-8'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action (Unified Settings) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131822] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              aria-label="Open Settings"
            >
              <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <main id="top" className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 pb-28 md:py-10">
        {/* Intro Strip */}
        <div className="mb-6 md:mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Schedule text alerts and voice calls
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {counts.upcoming} upcoming
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{counts.voice} voice</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{counts.text} text</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{counts.completed} completed</span>
              {calendarSystem === 'ethiopian' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-600 dark:text-blue-400 font-medium">
                    Ethiopian Calendar
                  </span>
                </>
              )}
            </div>
          </div>

          {notificationStatus === 'default' && !dismissedNotifPrompt && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Enable browser notifications</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedNotifPrompt(true)}
                className="min-h-[44px] px-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                aria-label="Dismiss notification prompt"
              >
                Later
              </button>
            </div>
          )}
        </div>

        {storageError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
          >
            {storageError}
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/35 px-4 py-3 text-sm text-blue-900 dark:text-blue-200"
          >
            <span className="flex items-center gap-2">
              <Repeat className="h-4 w-4 shrink-0" />
              <span>{statusNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Close
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Reminder Composer */}
          <div
            className={`lg:col-span-5 ${
              mobileTab === 'create' ? 'block' : 'hidden lg:block'
            }`}
          >
            <ReminderComposer
              onCreateBatch={handleCreateBatch}
              activeMode={composerMode}
              onModeChange={setComposerMode}
              calendarSystem={calendarSystem}
              customSounds={customSounds}
              onUploadCustomSound={handleUploadCustomSound}
              onDeleteCustomSound={handleDeleteCustomSound}
              defaultRepeatInterval={defaultRepeatInterval}
              onDefaultRepeatChange={handleDefaultRepeatChange}
              defaultTextSound={defaultTextSound}
              onDefaultTextSoundChange={handleDefaultTextSoundChange}
              defaultRingtone={defaultRingtone}
              onDefaultRingtoneChange={handleDefaultRingtoneChange}
            />
          </div>

          {/* Right Column: Reminders Dashboard */}
          <section
            aria-label="Scheduled reminders"
            className={`lg:col-span-7 ${
              mobileTab !== 'create' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* Dashboard Toolbar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter reminders"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1"
              >
                {(
                  [
                    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
                    { id: 'completed', label: 'Completed', count: counts.completed },
                    { id: 'all', label: 'All', count: counts.total },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectFilter(tab.id)}
                      className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}{' '}
                      <span className="ml-1 font-mono tabular-nums opacity-70">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {(filter === 'voice' || filter === 'text') && (
                  <button
                    type="button"
                    onClick={() => handleSelectFilter('all')}
                    className="min-h-[40px] rounded-lg px-2.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap"
                  >
                    Showing {filter === 'voice' ? 'Voice' : 'Text'} · Reset
                  </button>
                )}

                {counts.completed > 0 && filter === 'completed' && (
                  <button
                    type="button"
                    onClick={handleClearCompleted}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear completed</span>
                  </button>
                )}
              </div>
            </div>

            {/* Reminder List */}
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] animate-pulse"
                  />
                ))}
              </div>
            ) : sortedAndFiltered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-[#131822]/60 px-6 py-12 text-center">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {filter === 'completed'
                    ? 'No completed reminders yet'
                    : filter === 'voice'
                    ? 'No voice call reminders scheduled'
                    : 'No upcoming reminders'}
                </p>
                <p className="mt-1.5 mx-auto max-w-sm text-sm text-slate-500 dark:text-slate-400">
                  {filter === 'completed'
                    ? 'Dismissed and answered one-time reminders will appear here so you can test or restore them.'
                    : 'Create single or batch reminders with custom sounds, recurring schedules, or voice calls.'}
                </p>

                {filter !== 'completed' && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMode('text');
                        setMobileTab('create');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                    >
                      <MessageSquareText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>New Text Alert</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMode('voice');
                        setMobileTab('create');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                    >
                      <PhoneCall className="h-4 w-4" />
                      <span>Record Voice Call</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {sortedAndFiltered.map((reminder) => (
                  <ReminderCard
                    key={reminder.id}
                    reminder={reminder}
                    now={now}
                    calendarSystem={calendarSystem}
                    customSounds={customSounds}
                    onPreview={handlePreviewReminder}
                    onToggleStatus={handleToggleStatus}
                    onDelete={handleDeleteReminder}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (single fixed surface, ~8% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0E14]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-3 h-16 items-center">
          <button
            type="button"
            onClick={() => setMobileTab('create')}
            className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              mobileTab === 'create'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <PlusCircle className="h-5 w-5" />
            <span>Create</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilter('upcoming');
              setMobileTab('upcoming');
            }}
            className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              mobileTab === 'upcoming'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Clock className="h-5 w-5" />
            <span>Upcoming ({counts.upcoming})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilter('completed');
              setMobileTab('completed');
            }}
            className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              mobileTab === 'completed'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>Completed ({counts.completed})</span>
          </button>
        </div>
      </nav>

      {/* Unified Settings Modal (Calendar, Theme, App Lock PIN) */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        calendarSystem={calendarSystem}
        onCalendarSystemChange={handleCalendarSystemChange}
        themePreference={themePreference}
        onThemePreferenceChange={setThemePreference}
        pinEnabled={pinEnabled}
        onPinStatusChange={(enabled) => {
          setPinEnabled(enabled);
          if (!enabled) setIsAppLocked(false);
        }}
        onLockNow={() => setIsAppLocked(true)}
      />

      {/* PIN Lock Screen (z-40 so scheduled calls & alarms at z-50 always ring through on top!) */}
      {isAppLocked && <PinLockScreen onUnlock={() => setIsAppLocked(false)} />}

      {/* Active Alert Overlays (z-50) */}
      {activeAlert && activeAlert.reminder.mode === 'voice' && (
        <IncomingCallOverlay
          key={`${activeAlert.reminder.id}_${activeAlert.triggeredAt}`}
          alert={activeAlert}
          calendarSystem={calendarSystem}
          customSounds={customSounds}
          onAcknowledge={handleAcknowledgeActiveAlert}
          onDismiss={handleDismissActiveAlert}
          onMissedTimeout={activeAlert.isPreview ? undefined : handleMissedTimeout}
          onSnooze={activeAlert.isPreview ? undefined : handleSnoozeActiveAlert}
        />
      )}

      {activeAlert && activeAlert.reminder.mode === 'text' && (
        <TextAlertOverlay
          key={`${activeAlert.reminder.id}_${activeAlert.triggeredAt}`}
          alert={activeAlert}
          calendarSystem={calendarSystem}
          customSounds={customSounds}
          onDismiss={handleDismissActiveAlert}
          onMissedTimeout={activeAlert.isPreview ? undefined : handleMissedTimeout}
          onSnooze={activeAlert.isPreview ? undefined : handleSnoozeActiveAlert}
        />
      )}
    </div>
  );
}
