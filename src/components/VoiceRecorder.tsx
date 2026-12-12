import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, Pause, RotateCcw, Upload, AlertCircle } from 'lucide-react';
import { formatDuration } from '../utils/timeFormat';

export interface RecordedAudio {
  blob: Blob;
  durationSec: number;
  mimeType: string;
}

interface VoiceRecorderProps {
  value: RecordedAudio | null;
  onChange: (audio: RecordedAudio | null) => void;
  onRecordingStateChange?: (recording: boolean) => void;
}

const BAR_COUNT = 24;

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  value,
  onChange,
  onRecordingStateChange,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.14));

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!value?.blob) {
      setPreviewUrl(null);
      setIsPlaying(false);
      setPlaybackTime(0);
      return;
    }
    const url = URL.createObjectURL(value.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [value]);

  const cleanupRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
    };
  }, []);

  const updateWaveform = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);

    const step = Math.max(1, Math.floor(data.length / BAR_COUNT));
    const nextLevels: number[] = [];
    for (let i = 0; i < BAR_COUNT; i++) {
      const sliceVal = data[i * step] ?? 0;
      const normalized = Math.max(0.12, Math.min(1, sliceVal / 190));
      nextLevels.push(normalized);
    }
    setLevels(nextLevels);
    rafRef.current = window.requestAnimationFrame(updateWaveform);
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser. You can upload an audio clip instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      // Setup live waveform analyzer
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const resolvedType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: resolvedType });

        cleanupRecordingResources();
        setIsRecording(false);
        onRecordingStateChange?.(false);
        setLevels(Array(BAR_COUNT).fill(0.14));

        if (blob.size > 0) {
          onChange({
            blob,
            durationSec,
            mimeType: resolvedType,
          });
        } else {
          setError('No audio was captured. Please try recording again.');
        }
      };

      recorder.onerror = () => {
        cleanupRecordingResources();
        setIsRecording(false);
        onRecordingStateChange?.(false);
        setError('Recording encountered an error. Please try again.');
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      onRecordingStateChange?.(true);
      onChange(null);

      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 250);

      if (analyserRef.current) {
        rafRef.current = window.requestAnimationFrame(updateWaveform);
      }
    } catch (err) {
      cleanupRecordingResources();
      setIsRecording(false);
      onRecordingStateChange?.(false);
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        setError('Microphone permission was denied. Allow microphone access or upload an audio clip below.');
      } else {
        setError('Could not access microphone. Check your audio input or upload a clip below.');
      }
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      cleanupRecordingResources();
      setIsRecording(false);
      onRecordingStateChange?.(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    const tempUrl = URL.createObjectURL(file);
    const probe = new Audio(tempUrl);

    const durationSec = await new Promise<number>((resolve) => {
      probe.onloadedmetadata = () => {
        const dur = Number.isFinite(probe.duration) ? Math.max(1, Math.round(probe.duration)) : 5;
        URL.revokeObjectURL(tempUrl);
        resolve(dur);
      };
      probe.onerror = () => {
        URL.revokeObjectURL(tempUrl);
        resolve(5);
      };
    });

    onChange({
      blob: file,
      durationSec,
      mimeType: file.type || 'audio/mpeg',
    });
  };

  const togglePlayback = () => {
    const audio = audioElemRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setError('Unable to play this audio recording.'));
    }
  };

  const clearRecording = () => {
    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
    setIsPlaying(false);
    setPlaybackTime(0);
    onChange(null);
  };

  const totalDur = value?.durationSec ?? 1;
  const progressPct = value ? Math.min(100, (playbackTime / Math.max(0.1, totalDur)) * 100) : 0;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4">
      {previewUrl && (
        <audio
          ref={audioElemRef}
          src={previewUrl}
          onTimeUpdate={(e) => setPlaybackTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setIsPlaying(false);
            setPlaybackTime(0);
          }}
          className="hidden"
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleUploadFile}
        className="hidden"
      />

      {!isRecording && !value && (
        <div className="flex flex-col items-center text-center py-3">
          <button
            type="button"
            onClick={startRecording}
            className="group relative flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm hover:bg-rose-500 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            aria-label="Start recording voice note"
          >
            <Mic className="h-7 w-7" />
          </button>
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            Tap to record your voice reminder
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Plays automatically when you answer the scheduled call
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Or upload audio file
          </button>
        </div>
      )}

      {isRecording && (
        <div className="flex flex-col items-center py-2">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-600 dark:bg-rose-400 animate-pulse" />
            <span>Recording</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatDuration(elapsedSec)}
            </span>
          </div>

          <div
            className="my-4 flex h-12 w-full max-w-xs items-center justify-center gap-1"
            aria-hidden="true"
          >
            {levels.map((level, i) => (
              <div
                key={i}
                className="w-1.5 rounded-full bg-rose-500 dark:bg-rose-400 transition-transform duration-75"
                style={{
                  height: '100%',
                  transform: `scaleY(${level})`,
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Square className="h-4 w-4 fill-current" />
            Stop Recording
          </button>
        </div>
      )}

      {!isRecording && value && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlayback}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-500 active:scale-95 transition-all"
              aria-label={isPlaying ? 'Pause preview' : 'Play recorded voice note'}
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  Voice note ready
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatDuration(isPlaying ? playbackTime : value.durationSec)}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-[width] duration-150"
                  style={{ width: `${isPlaying ? progressPct : 0}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={clearRecording}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              aria-label="Discard and record again"
              title="Record again"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
