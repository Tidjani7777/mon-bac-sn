import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  LayoutDashboard,
  BookOpen,
  Headphones,
  FileCheck2,
  BrainCircuit,
  Layers,
  Sparkles,
  User,
  ShieldCheck,
  LogOut,
  Download,
  RefreshCw,
  Save,
  GraduationCap,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  CheckCircle2,
  X
} from 'lucide-react';
import { supabase } from './lib/supabase';
import type {
  Annale,
  AudioLesson,
  Course,
  FlashcardDeck,
  Quiz,
  Serie,
  UserProfile
} from './types';
import { TaniaChat } from './components/TaniaChat';
import { AdminDashboard } from './components/AdminDashboard';
import { ThemeToggle } from './components/ThemeToggle';
import { AudioProvider } from './contexts/AudioContext';
import { AudioHub } from './components/AudioHub';
import { MiniAudioPlayer } from './components/MiniAudioPlayer';

type SectionId =
  | 'dashboard'
  | 'courses'
  | 'audio'
  | 'annales'
  | 'quizzes'
  | 'flashcards'
  | 'tania'
  | 'account'
  | 'admin';

const SERIES_LIST: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

const KEY_SUBJECTS_BY_SERIE: Record<Serie, string[]> = {
  S1: ['Mathématiques', 'Physique-Chimie', 'SVT'],
  S2: ['Mathématiques', 'Physique-Chimie', 'SVT'],
  S3: ['Mathématiques', 'Physique-Chimie', 'Sciences de l’Ingénieur'],
  L1: ['Philosophie', 'Français', 'Histoire-Géographie'],
  L2: ['Philosophie', 'Français', 'Histoire-Géographie'],
  "L'1": ['Philosophie', 'Français', 'Langues Vivantes'],
  G: ['Économie', 'Gestion / Comptabilité', 'Mathématiques'],
  T: ['Mathématiques', 'Physique-Chimie', 'Technologie']
};

const REVISION_TABS: {
  id: Extract<SectionId, 'courses' | 'annales' | 'quizzes' | 'flashcards'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'courses', label: 'Cours', icon: BookOpen },
  { id: 'annales', label: 'Annales', icon: FileCheck2 },
  { id: 'quizzes', label: 'Quiz', icon: BrainCircuit },
  { id: 'flashcards', label: 'Flashcards', icon: Layers }
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function matchesSerie(item: { serie?: string; series?: string[] }, selectedSerie: Serie): boolean {
  if (Array.isArray(item.series) && item.series.length > 0) {
    return item.series.includes(selectedSerie);
  }
  return item.serie === selectedSerie;
}

/**
 * Nettoie un éventuel message d'accueil incomplet où des variables vides
 * laissent des trous comme "Bonjour   ! Je suis   ," ou "(   )."
 */
function sanitizeTaniaGreeting(text: string, serieLabel: string): string {
  return text
    .replace(/\s+!\s+Je suis\s+,/g, ' ! Je suis Tania,')
    .replace(/\(\s*\)/g, `(Série ${serieLabel})`)
    .replace(/envoie une\s+sur laquelle/gi, "envoie une photo d'exercice sur laquelle")
    .replace(/[ \t]{2,}/g, ' ');
}

function TaniaWorkspace({
  profile,
  selectedSerie,
  onBackHome
}: {
  profile: UserProfile | null;
  selectedSerie: Serie;
  onBackHome: () => void;
}) {
  const safeSerie: Serie = selectedSerie || profile?.serie || 'S1';
  const safeProfile: UserProfile | null = profile
    ? {
        ...profile,
        first_name: profile.first_name?.trim() || 'Élève',
        serie: safeSerie
      }
    : null;

  useEffect(() => {
    const observer = new MutationObserver(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (node.nodeValue && (node.nodeValue.includes('Je suis') || node.nodeValue.includes('sur laquelle'))) {
          const cleaned = sanitizeTaniaGreeting(node.nodeValue, safeSerie);
          if (cleaned !== node.nodeValue) {
            node.nodeValue = cleaned;
          }
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [safeSerie]);

  return (
    <div className="min-h-screen sm:min-h-0 flex flex-col bg-slate-950 text-slate-100">
      {/* Barre de navigation mobile visible et contrastée */}
      <div className="sm:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-900 border-b border-slate-800 shadow-sm">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Accueil</span>
        </button>

        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-bold text-white">Tania IA</span>
          <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-[11px] font-semibold">
            {safeSerie}
          </span>
        </div>

        <ThemeToggle />
      </div>

      <div className="flex-1">
        <TaniaChat profile={safeProfile} />
      </div>
    </div>
  );
}

function AuthenticatedAppShell({
  profile,
  profiles,
  courses,
  audios,
  annales,
  quizzes,
  flashcards,
  selectedSerie,
  setSelectedSerie,
  onRefreshData,
  onSignOut
}: {
  profile: UserProfile | null;
  profiles: UserProfile[];
  courses: Course[];
  audios: AudioLesson[];
  annales: Annale[];
  quizzes: Quiz[];
  flashcards: FlashcardDeck[];
  selectedSerie: Serie;
  setSelectedSerie: React.Dispatch<React.SetStateAction<Serie>>;
  onRefreshData: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [section, setSection] = useState<SectionId>('dashboard');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [showBackCard, setShowBackCard] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [editFirstName, setEditFirstName] = useState(profile?.first_name || '');
  const [editLastName, setEditLastName] = useState(profile?.last_name || '');
  const [editPhone, setEditPhone] = useState(profile?.phone || '');
  const [editSerie, setEditSerie] = useState<Serie>(profile?.serie || 'S1');
  const [savingProfile, setSavingProfile] = useState(false);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (profile) {
      setEditFirstName(profile.first_name || '');
      setEditLastName(profile.last_name || '');
      setEditPhone(profile.phone || '');
      setEditSerie(profile.serie || 'S1');
    }
  }, [profile]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setStatusNote(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: editFirstName.trim(),
          last_name: editLastName.trim(),
          phone: editPhone.trim() || null,
          serie: editSerie,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id);
      if (error) throw error;
      await onRefreshData();
      setEditMode(false);
      setStatusNote('Profil mis à jour avec succès.');
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Impossible de mettre à jour le profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredCourses = useMemo(
    () =>
      courses.filter(
        (c) =>
          matchesSerie(c as Course & { series?: string[] }, selectedSerie) &&
          (!selectedSubjectFilter ||
            c.subject.toLowerCase().includes(selectedSubjectFilter.toLowerCase()))
      ),
    [courses, selectedSerie, selectedSubjectFilter]
  );
  const filteredAudios = useMemo(
    () => audios.filter((a) => a.serie === selectedSerie),
    [audios, selectedSerie]
  );
  const filteredAnnales = useMemo(
    () => annales.filter((an) => matchesSerie(an as Annale & { series?: string[] }, selectedSerie)),
    [annales, selectedSerie]
  );
  const filteredQuizzes = useMemo(
    () => quizzes.filter((q) => matchesSerie(q as Quiz & { series?: string[] }, selectedSerie)),
    [quizzes, selectedSerie]
  );
  const filteredFlashcards = useMemo(
    () =>
      flashcards.filter((f) =>
        matchesSerie(f as FlashcardDeck & { series?: string[] }, selectedSerie)
      ),
    [flashcards, selectedSerie]
  );

  const isRevisionSection =
    section === 'courses' ||
    section === 'annales' ||
    section === 'quizzes' ||
    section === 'flashcards';
  const isMobileChatView = section === 'tania';
  const keySubjects = KEY_SUBJECTS_BY_SERIE[selectedSerie] || [
    'Mathématiques',
    'Physique-Chimie',
    'SVT'
  ];

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || null;
  const activeDeck = flashcards.find((d) => d.id === activeDeckId) || null;

  const mobileNavItems: {
    id: SectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Accueil', icon: LayoutDashboard },
    { id: 'courses', label: 'Réviser', icon: BookOpen },
    { id: 'tania', label: 'Tania', icon: Sparkles },
    { id: 'account', label: 'Compte', icon: User }
  ];

  if (profile?.role === 'admin') {
    mobileNavItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  const desktopNavItems: {
    id: SectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'courses', label: 'Cours', icon: BookOpen },
    { id: 'audio', label: 'Mon Bac Audio', icon: Headphones },
    { id: 'annales', label: 'Annales', icon: FileCheck2 },
    { id: 'quizzes', label: 'Quiz', icon: BrainCircuit },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
    { id: 'tania', label: 'Tania IA', icon: Sparkles },
    { id: 'account', label: 'Compte', icon: User }
  ];

  if (profile?.role === 'admin') {
    desktopNavItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  return (
    <AudioProvider profile={profile}>
      {section === 'audio' ? (
        <>
          <AudioHub
            lessons={audios}
            serie={selectedSerie}
            onBackToApp={() => setSection('dashboard')}
          />
          <MiniAudioPlayer onOpenAudioHub={() => setSection('audio')} hasBottomNav={false} />
        </>
      ) : (
        <div
          className={`min-h-screen bg-slate-950 text-slate-100 ${
            isMobileChatView ? 'pb-16 sm:pb-16' : 'pb-28 sm:pb-16'
          }`}
        >
          <header
            className={`${
              isMobileChatView ? 'hidden sm:block' : 'block'
            } sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800`}
          >
            <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-white text-base tracking-tight">MonBac</span>
                <select
                  value={selectedSerie}
                  onChange={(e) => {
                    setSelectedSerie(e.target.value as Serie);
                    setSelectedSubjectFilter(null);
                    setActiveQuizId(null);
                    setActiveDeckId(null);
                  }}
                  aria-label="Choisir la série"
                  className="bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded-lg px-2.5 py-1 text-xs font-semibold"
                >
                  {SERIES_LIST.map((s) => (
                    <option key={s} value={s} className="bg-slate-900 text-white">
                      Série {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <ThemeToggle />
                {installPrompt && (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Installer l’app</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Se déconnecter"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="hidden sm:block border-t border-slate-800/70 bg-slate-900/40">
              <div className="max-w-6xl mx-auto px-4 flex items-center gap-1 overflow-x-auto py-1.5">
                {desktopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setStatusNote(null);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-emerald-600 text-white shadow'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          <main
            className={`${
              isMobileChatView
                ? 'max-w-6xl mx-auto px-0 sm:px-4 py-0 sm:py-6'
                : 'max-w-6xl mx-auto px-4 py-5 sm:py-6 space-y-6'
            }`}
          >
            {statusNote && !isMobileChatView && (
              <div className="bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 rounded-xl px-4 py-2.5 text-sm">
                {statusNote}
              </div>
            )}

            {isRevisionSection && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {REVISION_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = section === tab.id;
                  const count =
                    tab.id === 'courses'
                      ? filteredCourses.length
                      : tab.id === 'annales'
                        ? filteredAnnales.length
                        : tab.id === 'quizzes'
                          ? filteredQuizzes.length
                          : filteredFlashcards.length;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSection(tab.id);
                        setActiveQuizId(null);
                        setActiveDeckId(null);
                      }}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          active
                            ? 'bg-emerald-700/80 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {section === 'dashboard' && (
              <div className="space-y-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">
                      Bonjour {profile?.first_name || 'Élève'} !
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-400">
                      Préparation Baccalauréat • Série {selectedSerie}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="bg-gradient-to-br from-emerald-950/70 via-slate-900 to-slate-900 border border-emerald-700/40 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-semibold">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Tania IA — Tutrice personnelle</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        Bloqué sur un exercice ? Pose ta question ou envoie une photo.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('tania')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
                    >
                      <span>Discuter avec Tania</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
                        <Headphones className="w-3.5 h-3.5" />
                        <span>Mon Bac Audio ({filteredAudios.length})</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Ouvre l’espace audio dédié et garde le son actif pendant tes cours.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('audio')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs sm:text-sm font-semibold transition"
                    >
                      <Headphones className="w-4 h-4 text-emerald-400" />
                      <span>Ouvrir le studio audio</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setSection('courses')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Cours — Série {selectedSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredCourses.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('annales')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Annales — Série {selectedSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredAnnales.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('quizzes')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Quiz — Série {selectedSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredQuizzes.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('flashcards')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Flashcards — Série {selectedSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredFlashcards.length}</p>
                  </button>
                </div>

                <section className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-white">
                    Matières clés — Série {selectedSerie}
                  </h2>
                  <div className="space-y-2.5">
                    {keySubjects.map((subj) => {
                      const countForSubject = courses.filter(
                        (c) =>
                          matchesSerie(c as Course & { series?: string[] }, selectedSerie) &&
                          c.subject.toLowerCase().includes(subj.toLowerCase())
                      ).length;

                      return (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => {
                            setSelectedSubjectFilter(subj);
                            setSection('courses');
                          }}
                          className="w-full flex items-center justify-between bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 text-left transition"
                        >
                          <div>
                            <p className="font-semibold text-white text-sm">{subj}</p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {countForSubject}{' '}
                              {countForSubject > 1 ? 'cours disponibles' : 'cours disponible'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
                            <span>Réviser</span>
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {section === 'courses' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">
                    Cours — Série {selectedSerie}
                    {selectedSubjectFilter ? ` • ${selectedSubjectFilter}` : ''}
                  </h2>
                  {selectedSubjectFilter && (
                    <button
                      type="button"
                      onClick={() => setSelectedSubjectFilter(null)}
                      className="text-xs text-emerald-400 hover:underline"
                    >
                      Toutes les matières
                    </button>
                  )}
                </div>

                {filteredCourses.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-2">
                    <p className="text-sm text-slate-300">
                      Aucun cours publié pour cette sélection pour le moment.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('tania')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Demander une explication à Tania</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredCourses.map((c) => (
                      <article
                        key={c.id}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2.5"
                      >
                        <p className="text-xs text-emerald-400 font-semibold">
                          {c.subject} • {c.chapter}
                        </p>
                        <h3 className="font-bold text-white text-base">{c.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                          {c.summary}
                        </p>
                        <div className="pt-3 text-sm text-slate-200 leading-relaxed border-t border-slate-800 prose prose-sm max-w-none dark:prose-invert">
                          <ReactMarkdown>{c.content}</ReactMarkdown>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'annales' && (
              <div className="space-y-3">
                <h2 className="text-lg font-bold text-white">
                  Annales & Corrigés — Série {selectedSerie}
                </h2>
                {filteredAnnales.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucune annale disponible pour cette série.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {filteredAnnales.map((an) => (
                      <article
                        key={an.id}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3"
                      >
                        <div>
                          <p className="text-xs text-emerald-400 font-semibold">
                            {an.subject} • Session {an.year}
                          </p>
                          <h3 className="font-semibold text-white text-base">{an.title}</h3>
                        </div>
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-slate-200 leading-relaxed">
                          <ReactMarkdown>{an.subject_content}</ReactMarkdown>
                        </div>
                        <details className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3.5">
                          <summary className="cursor-pointer text-sm font-medium text-emerald-300">
                            Voir le corrigé détaillé
                          </summary>
                          <div className="mt-2 text-sm text-slate-200 leading-relaxed">
                            <ReactMarkdown>{an.correction_content}</ReactMarkdown>
                          </div>
                        </details>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'quizzes' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white">Quiz — Série {selectedSerie}</h2>
                {filteredQuizzes.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucun quiz disponible pour cette série.</p>
                ) : activeQuiz ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-emerald-400 font-semibold">
                          {activeQuiz.subject}
                        </p>
                        <h3 className="font-bold text-white text-base">{activeQuiz.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveQuizId(null);
                          setQuizAnswers({});
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-200"
                      >
                        Retour aux quiz
                      </button>
                    </div>

                    <div className="space-y-4">
                      {(activeQuiz.questions || []).map((q, qIdx) => {
                        const chosen = quizAnswers[qIdx];
                        return (
                          <div
                            key={qIdx}
                            className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5"
                          >
                            <p className="text-sm font-medium text-white">
                              {qIdx + 1}. {q.question}
                            </p>
                            <div className="space-y-1.5">
                              {(q.options || []).map((opt, oIdx) => {
                                const isSelected = chosen === oIdx;
                                const isCorrect = q.correctIndex === oIdx;
                                let style =
                                  'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700';
                                if (chosen !== undefined) {
                                  if (isCorrect) {
                                    style =
                                      'bg-emerald-950/70 border-emerald-600 text-emerald-200';
                                  } else if (isSelected) {
                                    style = 'bg-red-950/70 border-red-700 text-red-200';
                                  }
                                }
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                    }
                                    className={`w-full text-left px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition ${style}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {chosen !== undefined && q.explanation && (
                              <p className="text-xs text-slate-400 pt-1">{q.explanation}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredQuizzes.map((qz) => (
                      <div
                        key={qz.id}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs text-emerald-400 font-semibold">{qz.subject}</p>
                          <h3 className="font-semibold text-white">{qz.title}</h3>
                          <p className="text-xs text-slate-400">
                            {qz.questions?.length || 0} questions
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveQuizId(qz.id);
                            setQuizAnswers({});
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
                        >
                          Démarrer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'flashcards' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white">Flashcards — Série {selectedSerie}</h2>
                {filteredFlashcards.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucun paquet de flashcards pour cette série.
                  </p>
                ) : activeDeck ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 max-w-xl mx-auto">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-emerald-400 font-semibold">
                          {activeDeck.subject}
                        </p>
                        <h3 className="font-bold text-white text-base">{activeDeck.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDeckId(null);
                          setCardIndex(0);
                          setShowBackCard(false);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-200"
                      >
                        Retour aux paquets
                      </button>
                    </div>

                    {activeDeck.cards && activeDeck.cards.length > 0 ? (
                      <>
                        <div
                          onClick={() => setShowBackCard((v) => !v)}
                          className="cursor-pointer min-h-[180px] bg-slate-950 border border-slate-800 hover:border-emerald-700/60 rounded-2xl p-5 flex flex-col justify-between transition"
                        >
                          <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                            {showBackCard ? 'Réponse' : 'Question'} • Carte {cardIndex + 1}/
                            {activeDeck.cards.length}
                          </span>
                          <p className="text-sm sm:text-base text-white font-medium my-4">
                            {showBackCard
                              ? activeDeck.cards[cardIndex]?.back
                              : activeDeck.cards[cardIndex]?.front}
                          </p>
                          <span className="text-xs text-slate-500">
                            Appuie sur la carte pour{' '}
                            {showBackCard ? 'voir la question' : 'révéler la réponse'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={cardIndex === 0}
                            onClick={() => {
                              setCardIndex((i) => Math.max(0, i - 1));
                              setShowBackCard(false);
                            }}
                            className="px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-xs font-medium text-white"
                          >
                            Précédente
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowBackCard((v) => !v)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                          >
                            {showBackCard ? 'Recto' : 'Verso'}
                          </button>
                          <button
                            type="button"
                            disabled={cardIndex >= activeDeck.cards.length - 1}
                            onClick={() => {
                              setCardIndex((i) =>
                                Math.min((activeDeck.cards?.length || 1) - 1, i + 1)
                              );
                              setShowBackCard(false);
                            }}
                            className="px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-xs font-medium text-white"
                          >
                            Suivante
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-400">
                        Ce paquet ne contient pas encore de cartes.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredFlashcards.map((d) => (
                      <div
                        key={d.id}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs text-emerald-400 font-semibold">{d.subject}</p>
                          <h3 className="font-semibold text-white">{d.title}</h3>
                          <p className="text-xs text-slate-400">{d.cards?.length || 0} cartes</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDeckId(d.id);
                            setCardIndex(0);
                            setShowBackCard(false);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
                        >
                          Réviser
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'tania' && (
              <TaniaWorkspace
                profile={profile}
                selectedSerie={selectedSerie}
                onBackHome={() => setSection('dashboard')}
              />
            )}

            {section === 'account' && profile && (
              <div className="max-w-xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <h2 className="text-lg font-bold text-white">Mon compte</h2>

                {!editMode ? (
                  <div className="space-y-4">
                    <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-2xl p-4 space-y-1.5">
                      <p className="font-semibold text-white text-base">
                        {profile.first_name} {profile.last_name}
                      </p>
                      <p className="text-sm text-emerald-300 font-medium">Série {profile.serie}</p>
                      <p className="text-sm text-slate-300">
                        {profile.phone ? profile.phone : 'Non renseigné'}
                      </p>
                      <p className="text-sm text-slate-400">{profile.email}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={onRefreshData}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Synchroniser</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditMode(true)}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
                      >
                        Modifier mon profil
                      </button>
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="px-4 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/60 border border-red-800/60 text-red-200 text-xs font-medium"
                      >
                        Se déconnecter
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Prénom</label>
                        <input
                          type="text"
                          value={editFirstName}
                          onChange={(e) => setEditFirstName(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Nom</label>
                        <input
                          type="text"
                          value={editLastName}
                          onChange={(e) => setEditLastName(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Téléphone</label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="77 000 00 00"
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Série</label>
                        <select
                          value={editSerie}
                          onChange={(e) => setEditSerie(e.target.value as Serie)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        >
                          {SERIES_LIST.map((s) => (
                            <option key={s} value={s}>
                              Série {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingProfile ? 'Enregistrement...' : 'Enregistrer'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditMode(false)}
                        className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium"
                      >
                        Annuler
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {section === 'admin' && profile?.role === 'admin' && (
              <AdminDashboard
                courses={courses}
                audios={audios}
                annales={annales}
                quizzes={quizzes}
                flashcardDecks={flashcards}
                profiles={profiles}
                onRefreshData={onRefreshData}
              />
            )}
          </main>

          <MiniAudioPlayer
            onOpenAudioHub={() => setSection('audio')}
            hasBottomNav={!isMobileChatView}
          />

          {!isMobileChatView && (
            <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur border-t border-slate-800">
              <div className="grid grid-flow-col auto-cols-fr px-1.5 py-1.5 gap-1">
                {mobileNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id || (item.id === 'courses' && isRevisionSection);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setStatusNote(null);
                      }}
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-semibold transition ${
                        active
                          ? 'text-emerald-400 bg-emerald-950/50'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </div>
      )}
    </AudioProvider>
  );
}

export function App() {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [audios, setAudios] = useState<AudioLesson[]>([]);
  const [annales, setAnnales] = useState<Annale[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardDeck[]>([]);

  const [selectedSerie, setSelectedSerie] = useState<Serie>('S1');
  const [loading, setLoading] = useState(true);

  const [showAuthCard, setShowAuthCard] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [signupSerie, setSignupSerie] = useState<Serie>('S1');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const fetchAllData = useCallback(async (currentUserId?: string | null) => {
    setLoading(true);
    try {
      const [coursesRes, audiosRes, annalesRes, quizzesRes, decksRes] = await Promise.all([
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('audio_lessons').select('*').order('created_at', { ascending: false }),
        supabase.from('annales').select('*').order('year', { ascending: false }),
        supabase.from('quizzes').select('*').order('created_at', { ascending: false }),
        supabase.from('flashcard_decks').select('*').order('created_at', { ascending: false })
      ]);

      if (!coursesRes.error && coursesRes.data) setCourses(coursesRes.data as Course[]);
      if (!audiosRes.error && audiosRes.data) setAudios(audiosRes.data as AudioLesson[]);
      if (!annalesRes.error && annalesRes.data) setAnnales(annalesRes.data as Annale[]);
      if (!quizzesRes.error && quizzesRes.data) setQuizzes(quizzesRes.data as Quiz[]);
      if (!decksRes.error && decksRes.data) setFlashcards(decksRes.data as FlashcardDeck[]);

      if (currentUserId) {
        const { data: myProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUserId)
          .single();

        if (myProfile) {
          const typedProfile = myProfile as UserProfile;
          setProfile(typedProfile);
          setSelectedSerie(typedProfile.serie || 'S1');

          if (typedProfile.role === 'admin') {
            const { data: allProfiles } = await supabase
              .from('profiles')
              .select('*')
              .order('created_at', { ascending: false });
            if (allProfiles) setProfiles(allProfiles as UserProfile[]);
          }
        }
      } else {
        setProfile(null);
        setProfiles([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      setSessionUserId(uid);
      fetchAllData(uid);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      setSessionUserId(uid);
      if (uid) setShowAuthCard(false);
      fetchAllData(uid);
    });

    return () => listener.subscription.unsubscribe();
  }, [fetchAllData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: phone.trim() || null,
              serie: signupSerie
            }
          }
        });
        if (error) throw error;
        if (data.user) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            email: email.trim(),
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim() || null,
            serie: signupSerie,
            role: 'student'
          });
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erreur d’authentification.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setShowAuthCard(false);
  };

  if (!loading && !sessionUserId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
        <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800/80">
          <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-base tracking-tight">MonBac</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-xs font-medium">
                  Sénégal
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                  setShowAuthCard(true);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                  setShowAuthCard(true);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                Commencer
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-4 py-8 sm:py-12 space-y-8 flex-1">
          <section className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-700/40 text-emerald-300 text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tania IA • Tutrice Baccalauréat 24h/24</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight max-w-2xl">
              Réussis ton Baccalauréat au Sénégal, série par série.
            </h1>

            <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
              Cours structurés, annales corrigées, quiz interactifs, studio audio et{' '}
              <strong className="text-slate-200 font-semibold">Tania</strong> pour t’expliquer
              chaque exercice étape par étape.
            </p>
          </section>

          <section className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Choisis ta série
            </p>
            <div className="flex flex-wrap gap-2">
              {SERIES_LIST.map((s) => {
                const active = selectedSerie === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSelectedSerie(s);
                      setSignupSerie(s);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-950/60'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    Série {s}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
              <BookOpen className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Cours & Résumés</h2>
              <p className="text-xs text-slate-400">Chapitres clairs pour Série {selectedSerie}</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
              <FileCheck2 className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Annales Corrigées</h2>
              <p className="text-xs text-slate-400">Sujets & corrigés détaillés</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
              <BrainCircuit className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Quiz & Flashcards</h2>
              <p className="text-xs text-slate-400">Entraînement rapide & mémorisation</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
              <Headphones className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Mon Bac Audio</h2>
              <p className="text-xs text-slate-400">Lecture continue même hors écran audio</p>
            </div>
          </section>

          <section className="bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-800/40 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Accès élève personnalisé • Série {selectedSerie}</span>
              </div>
              <p className="text-sm text-slate-300">
                Connecte-toi ou crée ton compte gratuitement pour discuter avec Tania et suivre tes
                révisions.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                  setShowAuthCard(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition"
              >
                <span>Créer un compte</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                  setShowAuthCard(true);
                }}
                className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition"
              >
                Se connecter
              </button>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-900 py-4 px-4 text-center text-xs text-slate-500">
          MonBac Sénégal • Préparation au Baccalauréat
        </footer>

        {showAuthCard && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl relative">
              <button
                type="button"
                onClick={() => setShowAuthCard(false)}
                aria-label="Fermer"
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-1 pr-8">
                <h2 className="text-xl font-bold text-white">
                  {authMode === 'login' ? 'Connexion à MonBac' : 'Créer ton compte élève'}
                </h2>
                <p className="text-xs text-slate-400">
                  {authMode === 'login'
                    ? 'Retrouve tes révisions et ta tutrice Tania IA.'
                    : `Inscris-toi pour la Série ${signupSerie} et accède à toutes les ressources.`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-medium transition ${
                    authMode === 'login'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-medium transition ${
                    authMode === 'signup'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Inscription
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Prénom</label>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Nom</label>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Téléphone</label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="77 000 00 00"
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Série</label>
                        <select
                          value={signupSerie}
                          onChange={(e) => setSignupSerie(e.target.value as Serie)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                        >
                          {SERIES_LIST.map((s) => (
                            <option key={s} value={s}>
                              Série {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Adresse e-mail</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mot de passe</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>

                {authError && (
                  <p className="text-xs text-red-400 bg-red-950/50 border border-red-800/60 rounded-xl p-2.5">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm transition"
                >
                  {authBusy
                    ? 'Chargement...'
                    : authMode === 'login'
                      ? 'Se connecter'
                      : 'Créer mon compte'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <AuthenticatedAppShell
      profile={profile}
      profiles={profiles}
      courses={courses}
      audios={audios}
      annales={annales}
      quizzes={quizzes}
      flashcards={flashcards}
      selectedSerie={selectedSerie}
      setSelectedSerie={setSelectedSerie}
      onRefreshData={() => fetchAllData(sessionUserId)}
      onSignOut={handleSignOut}
    />
  );
}

export default App;
