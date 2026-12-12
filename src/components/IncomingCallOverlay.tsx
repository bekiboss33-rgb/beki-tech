import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, RotateCcw, Volume2, Clock, Repeat } from 'lucide-react';
import { ActiveAlert, CalendarSystem, CustomSound } from '../types/reminder';
import {
  getRingtoneName,
  startRingtone,
  stopRingtone,
} from '../utils/audioEngine';
import { formatDuration, formatScheduledDateTime } from '../utils/timeFormat';

interface IncomingCallOverlayProps {
  alert: ActiveAlert;
  calendarSystem: CalendarSystem;
  customSounds: CustomSound[];
  onAcknowledge: () => void;
  onDismiss: () => void;
  onMissedTimeout?: () => void;
  onSnooze?: (minutes: number) => void;
}

type CallPhase = 'ringing' | 'answered';

const AUTO_MISS_SECONDS = 30;

export const IncomingCallOverlay: React.FC<IncomingCallOverlayProps> = ({
  alert,
  calendarSystem,
  customSounds,
  onAcknowledge,
  onDismiss,
  onMissedTimeout,
  onSnooze,
}) => {
  const { reminder, isPreview } = alert;
  const repeatMin = reminder.repeatIntervalMin ?? 0;
  const hasAutoRepeat = !isPreview && repeatMin > 0;

  const [phase, setPhase] = useState<CallPhase>('ringing');
  const [callSeconds, setCallSeconds] = useState(0);
  const [autoMissLeft, setAutoMissLeft] = useState<number>(AUTO_MISS_SECONDS);

  const [loopEnabled, setLoopEnabled] = useState(true);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioEnded, setAudioEnded] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(reminder.audioDurationSec ?? 0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const missedFiredRef = useRef(false);

  // Start selected ringtone (built-in or custom IndexedDB blob) while ringing
  useEffect(() => {
    if (phase === 'ringing') {
      startRingtone(reminder.ringtoneId ?? 'modern-marimba', customSounds);
    } else {
      stopRingtone();
    }
    return () => {
      stopRingtone();
    };
  }, [phase, reminder.id, reminder.ringtoneId, customSounds]);

  // Prepare object URL for recorded audio blob immediately on mount
  useEffect(() => {
    if (reminder.audioBlob) {
      const url = URL.createObjectURL(reminder.audioBlob);
      setAudioUrl(url);
      return () => {
        URL.revokeObjectURL(url);
        setAudioUrl(null);
      };
    }
    setAudioUrl(null);
    return undefined;
  }, [reminder.audioBlob]);

  // 30-second unanswered auto-repeat countdown
  useEffect(() => {
    if (!hasAutoRepeat || phase !== 'ringing') return;

    const id = window.setInterval(() => {
      setAutoMissLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!missedFiredRef.current) {
            missedFiredRef.current = true;
            stopRingtone();
            onMissedTimeout?.();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [hasAutoRepeat, phase, onMissedTimeout]);

  // Track active call duration timer once answered
  useEffect(() => {
    if (phase !== 'answered') return;
    const id = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const playVoiceNote = () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) {
      setPlaybackError('No recorded audio was found for this reminder.');
      return;
    }

    setPlaybackError(null);
    setAudioEnded(false);
    audio.currentTime = 0;
    audio
      .play()
      .then(() => {
        setAudioPlaying(true);
      })
      .catch(() => {
        setPlaybackError('Tap Restart to start voice playback.');
        setAudioPlaying(false);
      });
  };

  const handleAnswer = () => {
    stopRingtone();
    setPhase('answered');
    onAcknowledge();
    playVoiceNote();
  };

  const handleDismissOrHangUp = () => {
    stopRingtone();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    onDismiss();
  };

  const handleSnooze = () => {
    stopRingtone();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    onSnooze?.(5);
  };

  const effectiveDuration = Math.max(audioDuration, reminder.audioDurationSec ?? 1, 1);
  const progressPct = Math.min(100, (audioCurrentTime / effectiveDuration) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Incoming Reminder Call"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#0F172A] via-[#0B1120] to-[#050811] px-6 py-10 sm:py-14 text-white"
    >
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          loop={loopEnabled}
          preload="auto"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setAudioDuration(dur);
            }
          }}
          onTimeUpdate={(e) => {
            setAudioCurrentTime(e.currentTarget.currentTime);
          }}
          onEnded={() => {
            setAudioPlaying(false);
            setAudioEnded(true);
          }}
          className="hidden"
        />
      )}

      {/* Top Metadata */}
      <div className="flex flex-col items-center text-center">
        <p className="text-xs font-medium tracking-wide text-slate-400">
          {isPreview
            ? 'Test Voice Call'
            : phase === 'ringing'
            ? reminder.missedCount && reminder.missedCount > 0
              ? `Incoming Voice Reminder · Retry #${reminder.missedCount}`
              : 'Incoming Voice Reminder'
            : 'Voice Reminder Connected'}
        </p>
        <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
          Reminder Call
        </h2>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-slate-300">
          <span className="max-w-[240px] truncate">{reminder.title}</span>
          <span aria-hidden="true" className="text-slate-500">
            ·
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {phase === 'answered'
              ? formatDuration(callSeconds)
              : formatScheduledDateTime(reminder.scheduledAt, Date.now(), calendarSystem)}
          </span>
          {phase === 'ringing' && (
            <>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="text-xs text-slate-400">
                {getRingtoneName(reminder.ringtoneId, customSounds)}
              </span>
            </>
          )}
        </div>

        {hasAutoRepeat && phase === 'ringing' && (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-mono tabular-nums text-amber-300/90">
            <Repeat className="h-3.5 w-3.5 shrink-0" />
            <span>
              Silences in {autoMissLeft}s · Re-calls in {repeatMin}m if missed
            </span>
          </p>
        )}
      </div>

      {/* Center Visual Avatar / Playback Stage */}
      <div className="my-6 flex flex-col items-center justify-center w-full max-w-sm">
        <div className="relative flex h-40 w-40 items-center justify-center">
          {phase === 'ringing' && (
            <>
              <span
                aria-hidden="true"
                className="animate-call-ripple absolute inset-0 rounded-full border border-emerald-400/40 bg-emerald-400/10"
              />
              <span
                aria-hidden="true"
                className="animate-call-ripple-delayed absolute inset-0 rounded-full border border-emerald-400/30 bg-emerald-400/5"
              />
            </>
          )}

          {phase === 'answered' && audioPlaying && (
            <span
              aria-hidden="true"
              className="animate-call-ripple absolute inset-2 rounded-full border border-blue-400/40 bg-blue-500/10"
            />
          )}

          <div
            className={`relative flex h-28 w-28 items-center justify-center rounded-full border transition-colors duration-300 ${
              phase === 'ringing'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                : 'border-blue-400/40 bg-blue-500/15 text-blue-300'
            }`}
          >
            {phase === 'ringing' ? (
              <Phone className="h-11 w-11 animate-phone-vibrate" />
            ) : (
              <Volume2 className="h-11 w-11" />
            )}
          </div>
        </div>

        {/* Active Playback Status */}
        {phase === 'answered' && (
          <div className="mt-6 w-full rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                {playbackError
                  ? playbackError
                  : audioPlaying
                  ? loopEnabled
                    ? 'Playing voice note on loop...'
                    : 'Playing your voice note...'
                  : audioEnded
                  ? 'Voice note finished'
                  : 'Ready to play'}
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {formatDuration(audioCurrentTime)} / {formatDuration(effectiveDuration)}
              </span>
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-blue-400 transition-[width] duration-150"
                style={{ width: `${audioEnded ? 100 : progressPct}%` }}
              />
            </div>

            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setLoopEnabled((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  loopEnabled
                    ? 'bg-blue-500/25 text-blue-200 border border-blue-400/30'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                <span>{loopEnabled ? 'Loop: On' : 'Loop: Off'}</span>
              </button>

              <button
                type="button"
                onClick={playVoiceNote}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Call Action Controls */}
      <div className="w-full max-w-xs pb-safe">
        {phase === 'ringing' ? (
          <div className="flex flex-col items-center gap-7">
            {!isPreview && onSnooze && (
              <button
                type="button"
                onClick={handleSnooze}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                <Clock className="h-4 w-4" />
                <span>Snooze 5 min</span>
              </button>
            )}

            <div className="flex w-full items-center justify-around">
              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDismissOrHangUp}
                  className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-950/50 hover:bg-rose-500 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-400"
                  aria-label="Dismiss and stop reminder call"
                >
                  <PhoneOff className="h-7 w-7" />
                </button>
                <span className="text-sm font-medium text-slate-300">Dismiss</span>
              </div>

              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAnswer}
                  className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-400 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
                  aria-label="Answer reminder call"
                >
                  <Phone className="h-7 w-7" />
                </button>
                <span className="text-sm font-medium text-slate-300">Answer</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={handleDismissOrHangUp}
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-950/50 hover:bg-rose-500 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-400"
              aria-label="Hang up reminder call"
            >
              <PhoneOff className="h-7 w-7" />
            </button>
            <span className="text-sm font-medium text-slate-300">Hang Up</span>
          </div>
        )}
      </div>
    </div>
  );
};
