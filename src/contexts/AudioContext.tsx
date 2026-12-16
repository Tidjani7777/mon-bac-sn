import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { AudioLesson, UserProfile } from '../types';

export interface AudioTrack {
  id: string;
  title: string;
  subject: string;
  chapter?: string | null;
  chapterOrder?: number;
  durationSeconds: number;
  audioPath?: string | null;
  audioUrl?: string | null;
  transcript?: string | null;
  coverUrl?: string | null;
}

export interface AudioStateContextValue {
  currentTrack: AudioTrack | null;
  queue: AudioTrack[];
  isPlaying: boolean;
  isLoading: boolean;
  playbackRate: number;
  isExpanded: boolean;
  error: string | null;
  playTrack: (track: AudioTrack, newQueue?: AudioTrack[], startAtSeconds?: number) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekTo: (seconds: number) => void;
  skipBy: (deltaSeconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  setExpanded: (open: boolean) => void;
  stopAndClear: () => void;
}

export interface AudioTimeContextValue {
  currentTime: number;
  duration: number;
}

export function lessonToTrack(lesson: AudioLesson): AudioTrack {
  const parsedDuration =
    typeof lesson.duration_seconds === 'number' && lesson.duration_seconds > 0
      ? lesson.duration_seconds
      : 0;

  return {
    id: lesson.id,
    title: lesson.title,
    subject: lesson.subject,
    chapter: lesson.chapter ?? null,
    chapterOrder: lesson.chapter_order ?? 1,
    durationSeconds: parsedDuration,
    audioPath: lesson.audio_path ?? null,
    audioUrl: lesson.audio_url ?? null,
    transcript: lesson.transcript ?? null,
    coverUrl: lesson.cover_url ?? null
  };
}

const AudioStateContext = createContext<AudioStateContextValue | null>(null);
const AudioTimeContext = createContext<AudioTimeContextValue>({ currentTime: 0, duration: 0 });

export function AudioProvider({
  children,
  profile
}: {
  children: React.ReactNode;
  profile: UserProfile | null;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  if (!audioRef.current && typeof Audio !== 'undefined') {
    const el = new Audio();
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    audioRef.current = el;
  }

  const [currentTrack, setCurrentTrack] = useState<AudioTrack | null>(null);
  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [isExpanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const currentTrackRef = useRef<AudioTrack | null>(null);
  const queueRef = useRef<AudioTrack[]>([]);
  const lastSavedSecRef = useRef<number>(0);
  const listenedAccumulatorRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const signedUrlCacheRef = useRef>(new Map());

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const resolveStreamUrl = useCallback(
    async (track: AudioTrack, forceRefresh = false): Promise<string> => {
      if (track.audioPath) {
        const cached = signedUrlCacheRef.current.get(track.audioPath);
        const now = Date.now();
        if (!forceRefresh && cached && cached.expiresAt > now + 60_000) {
          return cached.url;
        }

        const { data, error: signErr } = await supabase.storage
          .from('audios')
          .createSignedUrl(track.audioPath, 21600);

        if (signErr || !data?.signedUrl) {
          throw new Error(signErr?.message || 'Impossible de générer le lien audio sécurisé.');
        }

        signedUrlCacheRef.current.set(track.audioPath, {
          url: data.signedUrl,
          expiresAt: now + 21_600_000
        });
        return data.signedUrl;
      }

      if (track.audioUrl) {
        return track.audioUrl;
      }

      throw new Error('Aucune source audio disponible pour cette capsule.');
    },
    []
  );

  const persistProgress = useCallback(
    async (completed = false) => {
      const audio = audioRef.current;
      const track = currentTrackRef.current;
      if (!audio || !track || !profile?.id) return;

      const pos = Math.floor(audio.currentTime || 0);
      const deltaListen = Math.round(listenedAccumulatorRef.current);
      listenedAccumulatorRef.current = 0;

      if (pos === lastSavedSecRef.current && deltaListen === 0 && !completed) return;
      lastSavedSecRef.current = pos;

      try {
        await supabase.from('user_progress').upsert(
          {
            user_id: profile.id,
            content_type: 'audio',
            content_id: track.id,
            position_seconds: pos,
            listen_seconds: deltaListen,
            completed: completed || (audio.duration > 0 && pos >= Math.floor(audio.duration) - 3),
            last_played_at: new Date().toISOString()
          },
          { onConflict: 'user_id,content_type,content_id' }
        );
      } catch {
        // Ignorer les erreurs réseau ponctuelles
      }
    },
    [profile?.id]
  );

  const syncMediaSessionPosition = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const dur = audio.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const pos = Math.max(0, Math.min(dur, audio.currentTime || 0));
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: audio.playbackRate || 1,
        position: pos
      });
    } catch {
      // Ignorer si non supporté
    }
  }, []);

  const playTrack = useCallback(
    async (track: AudioTrack, newQueue?: AudioTrack[], startAtSeconds?: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      setError(null);
      setIsLoading(true);

      await persistProgress(false);

      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
      } else if (!queueRef.current.some((t) => t.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      setCurrentTrack(track);
      lastSavedSecRef.current = 0;
      listenedAccumulatorRef.current = 0;
      lastTickRef.current = Date.now();

      try {
        const url = await resolveStreamUrl(track, false);
        audio.src = url;
        audio.playbackRate = playbackRate;
        audio.load();

        if (typeof startAtSeconds === 'number' && startAtSeconds > 0) {
          await new Promise<void>((resolve) => {
            const onLoaded = () => {
              audio.removeEventListener('loadedmetadata', onLoaded);
              if (Number.isFinite(audio.duration) && startAtSeconds < audio.duration) {
                audio.currentTime = startAtSeconds;
              }
              resolve();
            };
            audio.addEventListener('loadedmetadata', onLoaded);
          });
        }

        await audio.play();
        setIsPlaying(true);

        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: `MonBac Sénégal • ${track.subject}`,
            album: track.chapter || 'Mon Bac Audio',
            artwork: track.coverUrl
              ? [
                  { src: track.coverUrl, sizes: '192x192', type: 'image/png' },
                  { src: track.coverUrl, sizes: '512x512', type: 'image/png' }
                ]
              : []
          });
          navigator.mediaSession.playbackState = 'playing';
        }
      } catch (err) {
        setIsPlaying(false);
        setError(err instanceof Error ? err.message : 'Erreur de lecture audio.');
      } finally {
        setIsLoading(false);
      }
    },
    [persistProgress, playbackRate, resolveStreamUrl]
  );

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrackRef.current) return;

    if (audio.paused) {
      setError(null);
      try {
        lastTickRef.current = Date.now();
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de reprendre la lecture.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      await persistProgress(false);
    }
  }, [persistProgress]);

  const seekTo = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const maxDur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : currentTrackRef.current?.durationSeconds || 0;
      const clamped = Math.max(0, maxDur > 0 ? Math.min(maxDur, seconds) : Math.max(0, seconds));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      syncMediaSessionPosition();
    },
    [syncMediaSessionPosition]
  );

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      seekTo((audio.currentTime || 0) + deltaSeconds);
    },
    [seekTo]
  );

  const setPlaybackRate = useCallback(
    (rate: number) => {
      setPlaybackRateState(rate);
      if (audioRef.current) {
        audioRef.current.playbackRate = rate;
      }
      syncMediaSessionPosition();
    },
    [syncMediaSessionPosition]
  );

  const playNext = useCallback(async () => {
    const track = currentTrackRef.current;
    const list = queueRef.current;
    if (!track || list.length === 0) return;

    const idx = list.findIndex((t) => t.id === track.id);
    const nextTrack = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    if (!nextTrack) {
      setIsPlaying(false);
      return;
    }

    try {
      await playTrack(nextTrack, list, 0);
    } catch {
      setIsPlaying(false);
    }
  }, [playTrack]);

  const playPrevious = useCallback(async () => {
    const audio = audioRef.current;
    const track = currentTrackRef.current;
    const list = queueRef.current;
    if (!audio || !track || list.length === 0) return;

    if (audio.currentTime > 4) {
      seekTo(0);
      return;
    }

    const idx = list.findIndex((t) => t.id === track.id);
    const prevTrack = idx > 0 ? list[idx - 1] : null;
    if (prevTrack) {
      await playTrack(prevTrack, list, 0);
    } else {
      seekTo(0);
    }
  }, [playTrack, seekTo]);

  const stopAndClear = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setExpanded(false);
    setCurrentTime(0);
    setDuration(0);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      const now = Date.now();
      if (!audio.paused && lastTickRef.current > 0) {
        const elapsedSec = (now - lastTickRef.current) / 1000;
        if (elapsedSec > 0 && elapsedSec < 5) {
          listenedAccumulatorRef.current += elapsedSec;
        }
      }
      lastTickRef.current = now;
      setCurrentTime(audio.currentTime || 0);
    };

    const handleLoadedMetadata = () => {
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : currentTrackRef.current?.durationSeconds || 0;
      setDuration(dur);
      syncMediaSessionPosition();
    };

    const handlePlay = () => {
      lastTickRef.current = Date.now();
      setIsPlaying(true);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
      syncMediaSessionPosition();
    };

    const handlePause = () => {
      setIsPlaying(false);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
      syncMediaSessionPosition();
      persistProgress(false);
    };

    const handleEnded = async () => {
      setIsPlaying(false);
      await persistProgress(true);
      await playNext();
    };

    const handleError = async () => {
      const track = currentTrackRef.current;
      if (track?.audioPath) {
        const resumeAt = audio.currentTime || 0;
        try {
          const freshUrl = await resolveStreamUrl(track, true);
          audio.src = freshUrl;
          audio.load();
          audio.currentTime = resumeAt;
          await audio.play();
          setIsPlaying(true);
          return;
        } catch {
          // Afficher l'erreur ci-dessous
        }
      }
      setIsPlaying(false);
      setError('Interruption du flux audio. Vérifie ta connexion puis réessaie.');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, [persistProgress, playNext, resolveStreamUrl, syncMediaSessionPosition]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (audioRef.current && !audioRef.current.paused) {
        persistProgress(false);
      }
    }, 10_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        persistProgress(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [persistProgress]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const actions: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => { togglePlayPause(); }],
      ['pause', () => { togglePlayPause(); }],
      ['seekbackward', (d) => { skipBy(-(d.seekOffset || 15)); }],
      ['seekforward', (d) => { skipBy(d.seekOffset || 15); }],
      ['seekto', (d) => { if (typeof d.seekTime === 'number') seekTo(d.seekTime); }],
      ['previoustrack', () => { playPrevious(); }],
      ['nexttrack', () => { playNext(); }]
    ];

    for (const [action, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignorer si non supporté
      }
    }
  }, [playNext, playPrevious, seekTo, skipBy, togglePlayPause]);

  return (
    <AudioStateContext.Provider
      value={{
        currentTrack,
        queue,
        isPlaying,
        isLoading,
        playbackRate,
        isExpanded,
        error,
        playTrack,
        togglePlayPause,
        seekTo,
        skipBy,
        setPlaybackRate,
        playNext,
        playPrevious,
        setExpanded,
        stopAndClear
      }}
    >
      <AudioTimeContext.Provider value={{ currentTime, duration }}>
        {children}
      </AudioTimeContext.Provider>
    </AudioStateContext.Provider>
  );
}

export function useAudioState() {
  const ctx = useContext(AudioStateContext);
  if (!ctx) throw new Error('useAudioState doit être utilisé dans AudioProvider');
  return ctx;
}

export function useAudioTime() {
  return useContext(AudioTimeContext);
}
