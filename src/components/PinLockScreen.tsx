import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { verifyPin } from '../utils/pinLock';

interface PinLockScreenProps {
  onUnlock: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinLockScreen: React.FC<PinLockScreenProps> = ({ onUnlock }) => {
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);

  const attemptVerify = useCallback(
    (candidate: string) => {
      if (verifyPin(candidate)) {
        setError(false);
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setEntered('');
          setError(false);
        }, 520);
      }
    },
    [onUnlock]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (error) return;
      setEntered((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          window.setTimeout(() => attemptVerify(next), 90);
        }
        return next;
      });
    },
    [attemptVerify, error]
  );

  const handleBackspace = useCallback(() => {
    if (error) return;
    setEntered((prev) => prev.slice(0, -1));
  }, [error]);

  const handleClear = useCallback(() => {
    setError(false);
    setEntered('');
  }, []);

  // Physical keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace, handleClear]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Lock PIN screen"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#F6F7F9] dark:bg-[#0B0E14] px-6 py-8 text-slate-900 dark:text-slate-100"
    >
      <div className="flex w-full max-w-xs flex-col items-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400">
          <Lock className="h-6 w-6" />
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Beki Note
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {error ? 'Incorrect PIN — try again' : 'Enter your 4-digit PIN to unlock'}
        </p>

        {/* PIN Dot Indicators */}
        <div
          className={`mt-7 flex items-center gap-4 ${error ? 'animate-pin-shake' : ''}`}
          aria-label={`${entered.length} of 4 digits entered`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full border-2 transition-all duration-150 ${
                  error
                    ? 'border-rose-500 bg-rose-500'
                    : filled
                    ? 'border-blue-600 bg-blue-600 dark:border-blue-400 dark:bg-blue-400 scale-110'
                    : 'border-slate-300 dark:border-slate-700 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {/* Tactile Keypad */}
        <div className="mt-9 grid w-full max-w-[264px] grid-cols-3 gap-4">
          {DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="flex h-16 w-16 mx-auto items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] font-mono text-2xl font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            className="flex h-16 w-16 mx-auto items-center justify-center rounded-full text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Clear
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="flex h-16 w-16 mx-auto items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] font-mono text-2xl font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            className="flex h-16 w-16 mx-auto items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Delete last digit"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
          Scheduled alarms and voice calls will still ring through while locked.
        </p>
      </div>
    </div>
  );
};
