import React, { useState } from 'react';
import {
  Calendar,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { CalendarSystem, ThemePreference } from '../types/reminder';
import { formatEthiopianDate } from '../utils/ethiopianCalendar';
import {
  disablePinLock,
  savePinAndEnable,
  verifyPin,
} from '../utils/pinLock';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  calendarSystem: CalendarSystem;
  onCalendarSystemChange: (system: CalendarSystem) => void;
  themePreference: ThemePreference;
  onThemePreferenceChange: (pref: ThemePreference) => void;
  pinEnabled: boolean;
  onPinStatusChange: (enabled: boolean) => void;
  onLockNow: () => void;
}

type PinFlowMode = 'idle' | 'setup' | 'change' | 'disable';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  calendarSystem,
  onCalendarSystemChange,
  themePreference,
  onThemePreferenceChange,
  pinEnabled,
  onPinStatusChange,
  onLockNow,
}) => {
  const [pinFlow, setPinFlow] = useState<PinFlowMode>('idle');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetPinFields = () => {
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinError(null);
  };

  const handlePinDigitInput = (value: string, setter: (v: string) => void) => {
    const cleaned = value.replace(/\D/g, '').slice(0, 4);
    setter(cleaned);
    setPinError(null);
  };

  const handleSubmitPinFlow = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccess(null);

    if (pinFlow === 'setup') {
      if (newPin.length !== 4) {
        setPinError('Enter a 4-digit PIN.');
        return;
      }
      if (newPin !== confirmPin) {
        setPinError('PIN entries do not match.');
        return;
      }
      savePinAndEnable(newPin);
      onPinStatusChange(true);
      setPinFlow('idle');
      resetPinFields();
      setPinSuccess('App Lock enabled with your 4-digit PIN.');
      return;
    }

    if (pinFlow === 'change') {
      if (!verifyPin(currentPin)) {
        setPinError('Current PIN is incorrect.');
        return;
      }
      if (newPin.length !== 4) {
        setPinError('New PIN must be 4 digits.');
        return;
      }
      if (newPin !== confirmPin) {
        setPinError('New PIN entries do not match.');
        return;
      }
      savePinAndEnable(newPin);
      onPinStatusChange(true);
      setPinFlow('idle');
      resetPinFields();
      setPinSuccess('Your 4-digit PIN has been updated.');
      return;
    }

    if (pinFlow === 'disable') {
      if (!verifyPin(currentPin)) {
        setPinError('Current PIN is incorrect.');
        return;
      }
      disablePinLock();
      onPinStatusChange(false);
      setPinFlow('idle');
      resetPinFields();
      setPinSuccess('App Lock has been turned off.');
    }
  };

  const todayDate = new Date();
  const todayGregorian = todayDate.toLocaleDateString([], {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const todayEthiopian = formatEthiopianDate(todayDate, true);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] shadow-2xl">
        {/* Mobile grab affordance */}
        <div className="sm:hidden pt-3 pb-1">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 sm:px-6 py-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Sections */}
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800 px-5 sm:px-6">
          {/* 1. Calendar System Switcher */}
          <section className="py-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3>Calendar System</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Switch date pickers and scheduled reminder dates between Gregorian and Ethiopian calendars.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => onCalendarSystemChange('gregorian')}
                className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  calendarSystem === 'gregorian'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Gregorian
              </button>
              <button
                type="button"
                onClick={() => onCalendarSystemChange('ethiopian')}
                className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  calendarSystem === 'ethiopian'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Ethiopian (የኢትዮጵያ)
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Today:</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {calendarSystem === 'ethiopian' ? todayEthiopian : todayGregorian}
              </span>
            </div>
          </section>

          {/* 2. Appearance / Theme Switcher */}
          <section className="py-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Sun className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3>Appearance</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Choose how Beki Note looks on this device.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              {(
                [
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                  { id: 'system', label: 'System', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = themePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onThemePreferenceChange(id)}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. App Lock (4-Digit PIN Protection) */}
          <section className="py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3>App Lock (4-Digit PIN)</h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Require a 4-digit PIN when opening Beki Note. Scheduled alerts and calls still ring through.
                </p>
              </div>
              <span
                className={`text-xs font-medium shrink-0 ${
                  pinEnabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {pinEnabled ? 'Enabled' : 'Off'}
              </span>
            </div>

            {pinSuccess && (
              <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {pinSuccess}
              </p>
            )}

            {pinFlow === 'idle' ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!pinEnabled ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetPinFields();
                      setPinSuccess(null);
                      setPinFlow('setup');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Enable PIN Lock</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLockNow();
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Lock Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        resetPinFields();
                        setPinSuccess(null);
                        setPinFlow('change');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Change PIN</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        resetPinFields();
                        setPinSuccess(null);
                        setPinFlow('disable');
                      }}
                      className="inline-flex min-h-[44px] items-center rounded-xl px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap"
                    >
                      Disable Lock
                    </button>
                  </>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSubmitPinFlow}
                className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {pinFlow === 'setup'
                    ? 'Set a 4-digit PIN'
                    : pinFlow === 'change'
                    ? 'Change your 4-digit PIN'
                    : 'Enter current PIN to disable App Lock'}
                </p>

                {(pinFlow === 'change' || pinFlow === 'disable') && (
                  <div>
                    <label
                      htmlFor="pin-current"
                      className="block text-xs text-slate-600 dark:text-slate-400"
                    >
                      Current PIN
                    </label>
                    <input
                      id="pin-current"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={currentPin}
                      onChange={(e) => handlePinDigitInput(e.target.value, setCurrentPin)}
                      placeholder="••••"
                      className="mt-1 h-11 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base font-mono tracking-[0.5em] text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                )}

                {(pinFlow === 'setup' || pinFlow === 'change') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="pin-new"
                        className="block text-xs text-slate-600 dark:text-slate-400"
                      >
                        New 4-digit PIN
                      </label>
                      <input
                        id="pin-new"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => handlePinDigitInput(e.target.value, setNewPin)}
                        placeholder="••••"
                        className="mt-1 h-11 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base font-mono tracking-[0.5em] text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pin-confirm"
                        className="block text-xs text-slate-600 dark:text-slate-400"
                      >
                        Confirm PIN
                      </label>
                      <input
                        id="pin-confirm"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPin}
                        onChange={(e) => handlePinDigitInput(e.target.value, setConfirmPin)}
                        placeholder="••••"
                        className="mt-1 h-11 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base font-mono tracking-[0.5em] text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>
                )}

                {pinError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {pinError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPinFlow('idle');
                      resetPinFields();
                    }}
                    className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold text-white transition-colors ${
                      pinFlow === 'disable'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {pinFlow === 'setup'
                      ? 'Save & Enable'
                      : pinFlow === 'change'
                      ? 'Update PIN'
                      : 'Disable Lock'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-5 sm:px-6 py-4 flex justify-end pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 px-5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
