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
  stopAndClear: () => Promise<void>;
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
  const pendingSeekRef = useRef<number | null>(null);
  const lastSavedSecRef = useRef<number>(0);
  const listenedAccumulatorRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const resolveStreamUrl = useCallback(async (track: AudioTrack): Promise<string> => {
    if (track.audioPath) {
      const { data, error: signErr } = await supabase.storage
        .from('audios')
        .createSignedUrl(track.audioPath, 21600);

      if (signErr || !data?.signedUrl) {
        throw new Error(signErr?.message || 'Impossible de générer le lien audio sécurisé.');
      }
      return data.signedUrl;
    }

    if (track.audioUrl) {
      return track.audioUrl;
    }

    throw new Error('Aucune source audio disponible pour cette capsule.');
  }, []);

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

      const initialSeek =
        typeof startAtSeconds === 'number' && startAtSeconds > 0 ? startAtSeconds : 0;
      pendingSeekRef.current = initialSeek > 0 ? initialSeek : null;

      setCurrentTrack(track);
      setCurrentTime(initialSeek);
      setDuration(track.durationSeconds || 0);
      lastSavedSecRef.current = Math.floor(initialSeek);
      listenedAccumulatorRef.current = 0;
      lastTickRef.current = Date.now();

      try {
        const url = await resolveStreamUrl(track);
        audio.src = url;
        audio.playbackRate = playbackRate;
        audio.load();

        if (audio.readyState >= 1 && pendingSeekRef.current !== null) {
          audio.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }

        await audio.play();
        setIsPlaying(true);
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

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Infinity;
    const clamped = Math.max(0, Math.min(seconds, maxDur));
    if (audio.readyState >= 1) {
      audio.currentTime = clamped;
    } else {
      pendingSeekRef.current = clamped;
    }
    setCurrentTime(clamped);
  }, []);

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      seekTo((audio.currentTime || 0) + deltaSeconds);
    },
    [seekTo]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const playNext = useCallback(async () => {
    const track = currentTrackRef.current;
    const list = queueRef.current;
    if (!track || list.length === 0) return;

    const idx = list.findIndex((t) => t.id === track.id);
    const nextTrack = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    if (nextTrack) {
      await playTrack(nextTrack, list, 0);
    } else {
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

  const stopAndClear = useCallback(async () => {
    await persistProgress(false);
    pendingSeekRef.current = null;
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
  }, [persistProgress]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      const now = Date.now();
      if (!audio.paused && lastTickRef.current > 0) {
        const dt = (now - lastTickRef.current) / 1000;
        if (dt > 0 && dt < 5) {
          listenedAccumulatorRef.current += dt;
        }
      }
      lastTickRef.current = now;
      setCurrentTime(audio.currentTime || 0);
    };

    const onLoadedMetadata = () => {
      if (pendingSeekRef.current !== null) {
        audio.currentTime = pendingSeekRef.current;
        setCurrentTime(pendingSeekRef.current);
        pendingSeekRef.current = null;
      }
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : currentTrackRef.current?.durationSeconds || 0;
      setDuration(dur);
    };

    const onEnded = async () => {
      setIsPlaying(false);
      await persistProgress(true);
      await playNext();
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
    };
  }, [persistProgress, playNext]);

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
