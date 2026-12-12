import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Music,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  playTextSound,
  previewRingtone,
  SoundOption,
  stopRingtone,
  stopTextSoundPreview,
  unlockAudioEngine,
} from '../utils/audioEngine';
import { CustomSound, RingtoneId, TextSoundId } from '../types/reminder';

interface SoundPickerProps<T extends TextSoundId | RingtoneId> {
  label: string;
  kind: 'text' | 'ringtone';
  options: SoundOption<string>[];
  customSounds: CustomSound[];
  selectedId: T;
  onSelect: (id: T) => void;
  onUploadCustomSound: (sound: CustomSound) => Promise<void>;
  onDeleteCustomSound: (id: string) => Promise<void>;
}

const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB safeguard

export function SoundPicker<T extends TextSoundId | RingtoneId>({
  label,
  kind,
  options,
  customSounds,
  selectedId,
  onSelect,
  onUploadCustomSound,
  onDeleteCustomSound,
}: SoundPickerProps<T>) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [customName, setCustomName] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSavingCustom, setIsSavingCustom] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredCustomSounds = customSounds.filter((s) => s.kind === kind);

  useEffect(() => {
    return () => {
      if (kind === 'ringtone') {
        stopRingtone();
      } else {
        stopTextSoundPreview();
      }
    };
  }, [kind]);

  const handlePreview = (id: string) => {
    unlockAudioEngine();

    if (previewingId === id) {
      if (kind === 'ringtone') stopRingtone();
      else stopTextSoundPreview();
      setPreviewingId(null);
      return;
    }

    setPreviewingId(id);
    if (kind === 'ringtone') {
      previewRingtone(id as RingtoneId, customSounds, () => {
        setPreviewingId((curr) => (curr === id ? null : curr));
      });
    } else {
      playTextSound(id as TextSoundId, customSounds, () => {
        setPreviewingId((curr) => (curr === id ? null : curr));
      });
    }
  };

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setUploadError(null);
    if (!file) return;

    if (file.size > MAX_AUDIO_SIZE_BYTES) {
      setUploadError('Audio file must be 15 MB or smaller.');
      return;
    }

    setPendingFile(file);
    const cleaned = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    setCustomName(cleaned.slice(0, 40) || 'My Custom Sound');
    setIsAddingCustom(true);
  };

  const handleSaveCustomSound = async () => {
    if (!pendingFile) {
      setUploadError('Choose an audio file first.');
      return;
    }
    const trimmedName = customName.trim();
    if (!trimmedName) {
      setUploadError('Give your custom sound a name.');
      return;
    }

    setIsSavingCustom(true);
    setUploadError(null);
    try {
      const id: `custom_${string}` = `custom_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      const newSound: CustomSound = {
        id,
        name: trimmedName,
        kind,
        blob: pendingFile,
        mimeType: pendingFile.type || 'audio/mpeg',
        createdAt: Date.now(),
      };

      await onUploadCustomSound(newSound);
      onSelect(id as T);
      setPendingFile(null);
      setCustomName('');
      setIsAddingCustom(false);
    } catch {
      setUploadError('Could not save custom sound to IndexedDB.');
    } finally {
      setIsSavingCustom(false);
    }
  };

  const handleDeleteCustom = async (id: string) => {
    if (previewingId === id) {
      if (kind === 'ringtone') stopRingtone();
      else stopTextSoundPreview();
      setPreviewingId(null);
    }
    await onDeleteCustomSound(id);
    if (selectedId === id) {
      const fallback = options[0]?.id;
      if (fallback) onSelect(fallback as T);
    }
  };

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg"
        onChange={handleFileChosen}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
          <Volume2 className="h-4 w-4 text-slate-400" />
          <span>{label}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            setUploadError(null);
            if (!isAddingCustom) {
              fileInputRef.current?.click();
            } else {
              setIsAddingCustom(false);
              setPendingFile(null);
            }
          }}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors whitespace-nowrap shrink-0"
        >
          {isAddingCustom ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Upload Custom Sound</span>
            </>
          )}
        </button>
      </div>

      {/* Inline Upload Confirmation Panel */}
      {isAddingCustom && (
        <div className="mb-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/25 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Music className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {pendingFile ? pendingFile.name : 'No file selected'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              <Upload className="h-3 w-3" />
              <span>Change</span>
            </button>
          </div>

          <div>
            <label
              htmlFor={`custom-sound-name-${kind}`}
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Custom sound name
            </label>
            <input
              id={`custom-sound-name-${kind}`}
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Morning Piano"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {uploadError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{uploadError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsAddingCustom(false);
                setPendingFile(null);
                setUploadError(null);
              }}
              className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveCustomSound}
              disabled={isSavingCustom}
              className="min-h-[40px] rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {isSavingCustom ? 'Saving...' : 'Save Sound'}
            </button>
          </div>
        </div>
      )}

      {uploadError && !isAddingCustom && (
        <p className="mb-2 text-xs text-rose-600 dark:text-rose-400">{uploadError}</p>
      )}

      <div
        role="radiogroup"
        aria-label={label}
        className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 overflow-hidden"
      >
        {/* Custom Uploaded Sounds */}
        {filteredCustomSounds.map((sound) => {
          const isSelected = selectedId === sound.id;
          const isPlaying = previewingId === sound.id;

          return (
            <div
              key={sound.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                isSelected
                  ? 'bg-blue-50/70 dark:bg-blue-500/10'
                  : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  unlockAudioEngine();
                  onSelect(sound.id as T);
                }}
                className="flex min-h-[44px] flex-1 items-center gap-3 text-left min-w-0"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {sound.name}
                  </span>
                  <span className="block text-xs text-blue-600 dark:text-blue-400 truncate">
                    Custom uploaded audio
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePreview(sound.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isPlaying
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                  aria-label={isPlaying ? `Stop preview of ${sound.name}` : `Preview ${sound.name}`}
                >
                  {isPlaying ? (
                    <>
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteCustom(sound.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  aria-label={`Delete custom sound ${sound.name}`}
                  title="Delete custom sound"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Built-in Offline Synthesized Sounds */}
        {options.map((opt) => {
          const isSelected = selectedId === opt.id;
          const isPlaying = previewingId === opt.id;

          return (
            <div
              key={opt.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                isSelected
                  ? 'bg-blue-50/70 dark:bg-blue-500/10'
                  : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  unlockAudioEngine();
                  onSelect(opt.id as T);
                }}
                className="flex min-h-[44px] flex-1 items-center gap-3 text-left min-w-0"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {opt.name}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                    {opt.description}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePreview(opt.id)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isPlaying
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
                aria-label={isPlaying ? `Stop preview of ${opt.name}` : `Preview ${opt.name}`}
              >
                {isPlaying ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>{kind === 'ringtone' ? 'Stop' : 'Playing'}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
