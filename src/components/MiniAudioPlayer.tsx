import React from 'react';
import { Pause, Play, RotateCw, Headphones, X } from 'lucide-react';
import { useAudioState, useAudioTime } from '../contexts/AudioContext';

interface MiniAudioPlayerProps {
  onOpenAudioHub: () => void;
  hasBottomNav?: boolean;
}

function formatShortClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function MiniAudioPlayer({ onOpenAudioHub, hasBottomNav = true }: MiniAudioPlayerProps) {
  const { currentTrack, isPlaying, togglePlayPause, skipBy, stopAndClear } = useAudioState();
  const { currentTime, duration } = useAudioTime();

  if (!currentTrack) return null;

  const totalDur = duration > 0 ? duration : currentTrack.durationSeconds || 0;
  const pct = totalDur > 0 ? Math.min(100, Math.max(0, (currentTime / totalDur) * 100)) : 0;

  return (
    <div
      className={`fixed inset-x-0 z-40 px-2.5 sm:px-4 pointer-events-none ${
        hasBottomNav ? 'bottom-16 sm:bottom-4' : 'bottom-3 sm:bottom-4'
      }`}
    >
      <div className="max-w-2xl mx-auto pointer-events-auto bg-slate-900/95 backdrop-blur-md border border-emerald-700/50 rounded-2xl shadow-2xl overflow-hidden">
        <div className="h-1 bg-slate-800 w-full">
          <div
            className="h-full bg-emerald-500 transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onOpenAudioHub}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{currentTrack.title}</p>
              <p className="text-[11px] text-emerald-400 truncate">
                {currentTrack.subject}
                {totalDur > 0
                  ? ` • ${formatShortClock(currentTime)} / ${formatShortClock(totalDur)}`
                  : ' • Ouvrir le studio'}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => skipBy(15)}
              title="+15 secondes"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Lecture'}
              className="w-9 h-9 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center transition"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void stopAndClear()}
              title="Arrêter le son"
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
