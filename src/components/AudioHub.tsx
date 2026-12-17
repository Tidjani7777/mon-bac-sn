import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Headphones,
  Play,
  Pause,
  ListMusic,
  Volume2,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward
} from 'lucide-react';
import { lessonToTrack, useAudioState, useAudioTime } from '../contexts/AudioContext';
import type { AudioLesson, Serie } from '../types';

interface AudioHubProps {
  lessons: AudioLesson[];
  serie: Serie;
  onBackToApp: () => void;
}

type AudioLessonWithSeries = AudioLesson & { series?: string[] };

function matchesAudioSerie(lesson: AudioLessonWithSeries, serie: Serie): boolean {
  if (Array.isArray(lesson.series) && lesson.series.length > 0) {
    return lesson.series.includes(serie);
  }
  return lesson.serie === serie;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function AudioHub({ lessons, serie, onBackToApp }: AudioHubProps) {
  const {
    currentTrack,
    isPlaying,
    playbackRate,
    error,
    playTrack,
    togglePlayPause,
    seekTo,
    skipBy,
    setPlaybackRate,
    playNext,
    playPrevious
  } = useAudioState();
  const { currentTime, duration } = useAudioTime();

  const [selectedSubject, setSelectedSubject] = useState<string>('Toutes');

  const serieLessons = useMemo(
    () =>
      lessons
        .filter((l) => matchesAudioSerie(l as AudioLessonWithSeries, serie))
        .sort((a, b) => (a.chapter_order ?? 1) - (b.chapter_order ?? 1)),
    [lessons, serie]
  );

  const subjects = useMemo(() => {
    const set = new Set<string>(['Toutes']);
    for (const l of serieLessons) {
      if (l.subject) set.add(l.subject);
    }
    return Array.from(set);
  }, [serieLessons]);

  const visibleLessons = useMemo(() => {
    if (selectedSubject === 'Toutes') return serieLessons;
    return serieLessons.filter((l) => l.subject === selectedSubject);
  }, [serieLessons, selectedSubject]);

  const tracks = useMemo(() => visibleLessons.map(lessonToTrack), [visibleLessons]);

  const totalMinutes = useMemo(() => {
    const sumSec = serieLessons.reduce((acc, l) => acc + (l.duration_seconds || 0), 0);
    return Math.max(1, Math.round(sumSec / 60));
  }, [serieLessons]);

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    playTrack(tracks[0], tracks, 0);
  };

  const activeDuration = duration > 0 ? duration : currentTrack?.durationSeconds || 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-36">
      <div className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800/80">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Retour</span>
          </button>

          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-emerald-400" />
            <span className="font-bold text-sm text-white">Mon Bac Audio</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-800/60 text-[11px] font-semibold">
              Série {serie}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-5 space-y-6">
        <section className="bg-gradient-to-br from-emerald-950/75 via-slate-900 to-slate-900 border border-emerald-800/40 rounded-3xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Studio d’écoute • Série {serie}
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white">
                Révise à l’oreille, même écran éteint
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                {serieLessons.length} capsule{serieLessons.length > 1 ? 's' : ''} • ~{totalMinutes} min • La lecture continue quand tu quittes l’écran audio.
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Volume2 className="w-6 h-6" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={handlePlayAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold transition"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Tout écouter</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 rounded-xl p-1">
              {[1, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    playbackRate === rate
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>

          {currentTrack && (
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-emerald-400 font-medium truncate">
                    {currentTrack.subject}
                  </p>
                  <p className="text-sm font-bold text-white truncate">{currentTrack.title}</p>
                </div>
                <span className="text-xs font-mono text-slate-400 shrink-0">
                  {formatClock(currentTime)} / {formatClock(activeDuration)}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={activeDuration > 0 ? activeDuration : 100}
                step={1}
                value={Math.min(currentTime, activeDuration > 0 ? activeDuration : 100)}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Position de lecture"
                className="w-full accent-emerald-500 cursor-pointer"
              />

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={playPrevious}
                  title="Piste précédente"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => skipBy(-15)}
                  title="Reculer de 15 secondes"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Lecture'}
                  className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-lg"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => skipBy(15)}
                  title="Avancer de 15 secondes"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  title="Piste suivante"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-300 bg-red-950/60 border border-red-800/60 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </section>

        <section className="flex items-center gap-2 overflow-x-auto pb-1">
          {subjects.map((subj) => {
            const active = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition ${
                  active
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {subj}
              </button>
            );
          })}
        </section>

        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <ListMusic className="w-4 h-4 text-emerald-400" />
            <span>Capsules audio ({visibleLessons.length})</span>
          </div>

          {visibleLessons.length === 0 ? (
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 text-center text-sm text-slate-400">
              Aucune capsule audio publiée pour cette série ou matière.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleLessons.map((lesson, idx) => {
                const track = tracks[idx];
                const isCurrent = currentTrack?.id === lesson.id;
                const activeNow = isCurrent && isPlaying;

                return (
                  <div
                    key={lesson.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl p-3.5 border transition ${
                      isCurrent
                        ? 'bg-emerald-950/35 border-emerald-700/60'
                        : 'bg-slate-900/75 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-emerald-400 truncate">
                        {lesson.subject}
                        {lesson.chapter ? ` • ${lesson.chapter}` : ''}
                      </p>
                      <h2 className="font-semibold text-white text-sm truncate">{lesson.title}</h2>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {lesson.duration || formatClock(lesson.duration_seconds || 0)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isCurrent) {
                          togglePlayPause();
                        } else {
                          playTrack(track, tracks, idx);
                        }
                      }}
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition ${
                        activeNow
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                      aria-label={activeNow ? 'Mettre en pause' : 'Lire la capsule'}
                    >
                      {activeNow ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
