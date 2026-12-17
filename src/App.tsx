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
  Search,
  Send,
  ImagePlus,
  X
} from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  LITERARY_SERIES,
  LV1_OPTIONS,
  LV2_OPTIONS,
  type Annale,
  type AudioLesson,
  type Course,
  type FlashcardDeck,
  type LV1,
  type LV2,
  type Quiz,
  type Serie,
  type UserProfile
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
const QUICK_SERIES_CHIPS: Serie[] = ['S1', 'S2', 'L2', 'L1'];

const ALL_SUBJECTS_BY_SERIE: Record<Serie, string[]> = {
  S1: [
    'Mathématiques',
    'Physique-Chimie',
    'SVT',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  S2: [
    'Mathématiques',
    'Physique-Chimie',
    'SVT',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  S3: [
    'Mathématiques',
    'Physique-Chimie',
    'Sciences de l’Ingénieur',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  L1: [
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Langues Vivantes',
    'Mathématiques'
  ],
  L2: [
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Langues Vivantes',
    'Mathématiques'
  ],
  "L'1": [
    'Philosophie',
    'Français',
    'Langues Vivantes',
    'Histoire-Géographie',
    'Mathématiques'
  ],
  G: [
    'Économie',
    'Gestion / Comptabilité',
    'Mathématiques',
    'Français',
    'Philosophie',
    'Anglais'
  ],
  T: [
    'Mathématiques',
    'Physique-Chimie',
    'Technologie',
    'Philosophie',
    'Français',
    'Anglais'
  ]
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

function belongsToSubject(courseSubject: string, targetSubject: string): boolean {
  const a = courseSubject.toLowerCase().trim();
  const b = targetSubject.toLowerCase().trim();
  if (a === b || a.includes(b) || b.includes(a)) return true;
  if (b.includes('svt') && (a.includes('sciences de la vie') || a.includes('svt'))) return true;
  if (b.includes('philo') && a.includes('philosophie')) return true;
  if (
    b.includes('histoire') &&
    (a.includes('histoire') || a.includes('géographie') || a.includes('geographie'))
  ) {
    return true;
  }
  if (
    b.includes('gestion') &&
    (a.includes('gestion') || a.includes('comptabilité') || a.includes('comptabilite'))
  ) {
    return true;
  }
  return false;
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
  const [navHistory, setNavHistory] = useState<SectionId[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [quickSearch, setQuickSearch] = useState('');
  const [homeQuickPrompt, setHomeQuickPrompt] = useState('');
  const [showHomeTaniaCard, setShowHomeTaniaCard] = useState(true);

  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [openCourse, setOpenCourse] = useState<Course | null>(null);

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
  const [editLv1, setEditLv1] = useState<LV1>((profile?.lv1 as LV1) || 'Anglais');
  const [editLv2, setEditLv2] = useState<LV2>((profile?.lv2 as LV2) || 'Espagnol');
  const [savingProfile, setSavingProfile] = useState(false);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const navigateTo = useCallback(
    (nextSection: SectionId, options?: { subject?: string | null; course?: Course | null }) => {
      setStatusNote(null);
      if (options && 'subject' in options) {
        setOpenSubject(options.subject ?? null);
      }
      if (options && 'course' in options) {
        setOpenCourse(options.course ?? null);
      }
      if (nextSection !== section) {
        setNavHistory((prev) => [...prev, section]);
        setSection(nextSection);
      }
    },
    [section]
  );

  const handleGoBack = useCallback(() => {
    setStatusNote(null);

    if (section === 'courses') {
      if (openCourse) {
        setOpenCourse(null);
        return;
      }
      if (openSubject) {
        setOpenSubject(null);
        return;
      }
    }

    if (activeQuizId) {
      setActiveQuizId(null);
      setQuizAnswers({});
      return;
    }

    if (activeDeckId) {
      setActiveDeckId(null);
      setCardIndex(0);
      setShowBackCard(false);
      return;
    }

    setNavHistory((prev) => {
      if (prev.length === 0) {
        setSection('dashboard');
        return [];
      }
      const nextStack = [...prev];
      const previousSection = nextStack.pop() || 'dashboard';
      setSection(previousSection);
      return nextStack;
    });
  }, [section, openCourse, openSubject, activeQuizId, activeDeckId]);

  useEffect(() => {
    if (profile) {
      setEditFirstName(profile.first_name || '');
      setEditLastName(profile.last_name || '');
      setEditPhone(profile.phone || '');
      setEditSerie(profile.serie || 'S1');
      setEditLv1((profile.lv1 as LV1) || 'Anglais');
      setEditLv2((profile.lv2 as LV2) || 'Espagnol');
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
      const isLiterary = LITERARY_SERIES.includes(editSerie);
      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: editFirstName.trim(),
          last_name: editLastName.trim(),
          phone: editPhone.trim() || null,
          serie: editSerie,
          lv1: isLiterary ? editLv1 : null,
          lv2: isLiterary ? editLv2 : null,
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

  const serieCourses = useMemo(
    () => courses.filter((c) => matchesSerie(c as Course & { series?: string[] }, selectedSerie)),
    [courses, selectedSerie]
  );

  const searchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return serieCourses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.chapter.toLowerCase().includes(q)
    );
  }, [serieCourses, quickSearch]);

  const allSubjectsForSerie = useMemo(() => {
    const baseSubjects = ALL_SUBJECTS_BY_SERIE[selectedSerie] || [
      'Mathématiques',
      'Physique-Chimie',
      'SVT'
    ];
    const extraSubjects = serieCourses
      .map((c) => c.subject?.trim())
      .filter(
        (subj): subj is string =>
          Boolean(subj) && !baseSubjects.some((b) => belongsToSubject(subj, b))
      );

    return Array.from(new Set([...baseSubjects, ...extraSubjects]));
  }, [selectedSerie, serieCourses]);

  const coursesForOpenSubject = useMemo(() => {
    if (!openSubject) return [];
    return serieCourses.filter((c) => belongsToSubject(c.subject, openSubject));
  }, [serieCourses, openSubject]);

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

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || null;
  const activeDeck = flashcards.find((d) => d.id === activeDeckId) || null;

  const mobileNavItems: {
    id: SectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Accueil', icon: LayoutDashboard },
    { id: 'courses', label: 'Réviser', icon: BookOpen },
    { id: 'tania', label: 'Tania IA', icon: Sparkles },
    { id: 'audio', label: 'Audio', icon: Headphones },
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

  const backLabel =
    section === 'courses' && openCourse
      ? openSubject || 'Cours'
      : section === 'courses' && openSubject
        ? 'Matières'
        : 'Retour';

  const handleHomeQuickTaniaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowHomeTaniaCard(true);
    navigateTo('tania');
  };

  return (
    <AudioProvider profile={profile}>
      {section === 'audio' ? (
        <>
          <AudioHub
            lessons={audios}
            serie={selectedSerie}
            onBackToApp={handleGoBack}
          />
          <MiniAudioPlayer onOpenAudioHub={() => navigateTo('audio')} hasBottomNav={false} />
        </>
      ) : (
        <div
          className={`min-h-screen bg-[#060c10] text-slate-100 ${
            isMobileChatView ? 'pb-16 sm:pb-16' : 'pb-28 sm:pb-16'
          }`}
        >
          <header
            className={`${
              isMobileChatView ? 'hidden sm:block' : 'block'
            } sticky top-0 z-20 bg-[#060c10]/95 backdrop-blur border-b border-emerald-950/90`}
          >
            <div className="max-w-5xl mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="w-8 h-8 rounded-full bg-emerald-950 border border-emerald-700/50 flex items-center justify-center text-emerald-400 shrink-0"
                >
                  <GraduationCap className="w-4 h-4" />
                </button>
                <div className="leading-tight min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white text-sm tracking-tight truncate">
                      MonBac
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                      Série {selectedSerie}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">Sénégal</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <ThemeToggle />
                {installPrompt && (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Installer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo('account')}
                  title="Mon compte"
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-200 transition"
                >
                  <User className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Se déconnecter"
                  className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-3.5 pb-2.5 flex items-center justify-between gap-2 overflow-x-auto max-w-5xl mx-auto">
              <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                Bac Sénégal
              </span>
              <div className="flex items-center gap-1.5">
                {QUICK_SERIES_CHIPS.map((s) => {
                  const active = selectedSerie === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSelectedSerie(s);
                        setOpenSubject(null);
                        setOpenCourse(null);
                      }}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition whitespace-nowrap ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                          : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Série {s}
                    </button>
                  );
                })}
                {profile?.role === 'admin' && (
                  <select
                    value={selectedSerie}
                    onChange={(e) => setSelectedSerie(e.target.value as Serie)}
                    aria-label="Toutes les séries"
                    className="bg-slate-900 border border-slate-800 rounded-full px-2 py-0.5 text-[10px] text-slate-300 outline-none"
                  >
                    {SERIES_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="hidden sm:block border-t border-slate-800/70 bg-slate-900/40">
              <div className="max-w-5xl mx-auto px-4 flex items-center gap-1 overflow-x-auto py-1.5">
                {desktopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'courses') {
                          setOpenSubject(null);
                          setOpenCourse(null);
                        }
                        navigateTo(item.id);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-950'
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
                ? 'max-w-5xl mx-auto px-0 sm:px-4 py-0 sm:py-6'
                : 'max-w-5xl mx-auto px-3.5 py-3.5 sm:py-6 space-y-4'
            }`}
          >
            {section !== 'dashboard' && !isMobileChatView && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleGoBack}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-white transition"
                >
                  <ArrowLeft className="w-4 h-4 text-emerald-400" />
                  <span>Retour • {backLabel}</span>
                </button>
              </div>
            )}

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
                      ? serieCourses.length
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
                        setOpenSubject(null);
                        setOpenCourse(null);
                        setActiveQuizId(null);
                        setActiveDeckId(null);
                        navigateTo(tab.id);
                      }}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm shadow-emerald-950/60'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          active
                            ? 'bg-emerald-700/90 text-white'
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
              <div className="space-y-3.5">
                {/* Carte d'accueil & recherche */}
                <div className="bg-gradient-to-br from-[#0b2720] via-[#09181c] to-[#081116] border border-emerald-500/25 rounded-2xl p-3.5 sm:p-5 space-y-3 shadow-[0_0_25px_rgba(16,185,129,0.06)]">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-base sm:text-xl font-bold text-white">
                      Bonjour, {profile?.first_name || 'Élève'} •{' '}
                      <span className="text-emerald-400">Série {selectedSerie}</span>
                    </h1>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-600/30 text-[10px] font-semibold text-emerald-300 shrink-0">
                      {serieCourses.length} cours
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="home-quick-search"
                      name="homeQuickSearch"
                      type="text"
                      value={quickSearch}
                      onChange={(e) => setQuickSearch(e.target.value)}
                      placeholder="Rechercher un chapitre, une matière..."
                      className="w-full bg-[#091318]/95 border border-emerald-500/20 focus:border-emerald-400/60 rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-white placeholder-slate-400 outline-none"
                    />
                    {quickSearch && (
                      <button
                        type="button"
                        onClick={() => setQuickSearch('')}
                        aria-label="Effacer la recherche"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {searchResults.length > 0 && (
                    <div className="bg-[#071014] border border-slate-800 rounded-xl divide-y divide-slate-800/80 max-h-44 overflow-y-auto">
                      {searchResults.slice(0, 5).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            navigateTo('courses', { subject: item.subject, course: item })
                          }
                          className="w-full px-3 py-2 text-left hover:bg-slate-800/60 flex items-center justify-between gap-2 transition"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                            <p className="text-[10px] text-emerald-400 truncate">
                              {item.subject} • {item.chapter}
                            </p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Grille 2x2 des modules principaux */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => navigateTo('courses', { subject: null, course: null })}
                    className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-3.5 transition space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <BookOpen className="w-4 h-4 text-emerald-400" />
                      <span className="text-[10px] font-bold text-emerald-300/90">
                        {serieCourses.length}
                      </span>
                    </div>
                    <h2 className="font-bold text-white text-xs sm:text-sm pt-0.5">
                      Cours & Résumés
                    </h2>
                    <p className="text-[11px] text-slate-400 line-clamp-1">
                      Fiches • Série {selectedSerie}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('annales')}
                    className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-3.5 transition space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <FileCheck2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-[10px] font-bold text-emerald-300/90">
                        {filteredAnnales.length}
                      </span>
                    </div>
                    <h2 className="font-bold text-white text-xs sm:text-sm pt-0.5">
                      Annales Corrigées
                    </h2>
                    <p className="text-[11px] text-slate-400 line-clamp-1">
                      Sujets & corrigés
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('quizzes')}
                    className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-3.5 transition space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <BrainCircuit className="w-4 h-4 text-emerald-400" />
                      <span className="text-[10px] font-bold text-emerald-300/90">
                        {filteredQuizzes.length}
                      </span>
                    </div>
                    <h2 className="font-bold text-white text-xs sm:text-sm pt-0.5">
                      Quiz & Entraînement
                    </h2>
                    <p className="text-[11px] text-slate-400 line-clamp-1">
                      Questions Bac
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('flashcards')}
                    className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-3.5 transition space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <Layers className="w-4 h-4 text-emerald-400" />
                      <span className="text-[10px] font-bold text-emerald-300/90">
                        {filteredFlashcards.length}
                      </span>
                    </div>
                    <h2 className="font-bold text-white text-xs sm:text-sm pt-0.5">
                      Flashcards
                    </h2>
                    <p className="text-[11px] text-slate-400 line-clamp-1">
                      Mémorisation rapide
                    </p>
                  </button>
                </div>

                {/* Encart Tania IA compact style messagerie */}
                {showHomeTaniaCard && (
                  <div className="bg-[#09181d] border border-emerald-500/25 rounded-2xl p-3.5 space-y-2.5 shadow-[0_0_20px_rgba(16,185,129,0.05)]">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigateTo('tania')}
                        className="flex items-center gap-2 text-left"
                      >
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-bold text-white text-xs sm:text-sm">
                          Tania IA • Tutrice Bac
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHomeTaniaCard(false)}
                        aria-label="Masquer l'aperçu Tania"
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="bg-[#11242b] border border-slate-700/60 text-slate-200 rounded-xl rounded-bl-sm px-3 py-2 max-w-[88%]">
                        Salut ! Je suis Tania, ta tutrice. Pose-moi une question ou envoie une
                        photo d’exercice.
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => navigateTo('tania')}
                          className="bg-[#0f8a5f] hover:bg-[#129e6d] text-white font-medium rounded-xl rounded-br-sm px-3 py-2 max-w-[82%] text-left transition"
                        >
                          Besoin d’aide pour réviser la Série {selectedSerie}
                        </button>
                      </div>
                    </div>

                    <form
                      onSubmit={handleHomeQuickTaniaSubmit}
                      className="flex items-center gap-2 pt-0.5"
                    >
                      <div className="flex-1 flex items-center bg-[#061014] border border-slate-800 focus-within:border-emerald-500/60 rounded-xl px-2.5 py-1.5 gap-1.5">
                        <input
                          id="home-tania-input"
                          name="homeTaniaInput"
                          type="text"
                          value={homeQuickPrompt}
                          onChange={(e) => setHomeQuickPrompt(e.target.value)}
                          placeholder="Message à Tania..."
                          className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder-slate-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => navigateTo('tania')}
                          aria-label="Envoyer une photo à Tania"
                          className="text-slate-400 hover:text-emerald-400"
                        >
                          <ImagePlus className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="submit"
                        aria-label="Ouvrir la discussion avec Tania"
                        className="w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0 transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}

                {/* Raccourci Mon Bac Audio */}
                <button
                  type="button"
                  onClick={() => navigateTo('audio')}
                  className="w-full flex items-center justify-between gap-3 bg-[#09171c] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl px-3.5 py-3 text-left transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-950 border border-emerald-600/40 flex items-center justify-center text-emerald-400 shrink-0">
                      <Headphones className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white truncate">
                        Mon Bac Audio • Série {selectedSerie}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {filteredAudios.length} capsule(s) audio disponible(s)
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                </button>
              </div>
            )}

            {section === 'courses' && (
              <div className="space-y-5">
                {openCourse ? (
                  <article className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5 shadow-lg">
                    <div className="space-y-1.5 border-b border-slate-800 pb-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/40">
                          {openCourse.subject}
                        </span>
                        <span className="text-slate-400">{openCourse.chapter}</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-white pt-1">
                        {openCourse.title}
                      </h2>
                      {openCourse.summary && (
                        <p className="text-sm text-slate-400 leading-relaxed pt-1">
                          {openCourse.summary}
                        </p>
                      )}
                    </div>

                    <div className="text-[15.5px] text-slate-200 leading-relaxed space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-white [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-white [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-emerald-300 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                      <ReactMarkdown>{openCourse.content}</ReactMarkdown>
                    </div>

                    <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setOpenCourse(null)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Retour aux cours</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateTo('tania')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Demander à Tania</span>
                      </button>
                    </div>
                  </article>
                ) : openSubject ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                      <div>
                        <p className="text-xs text-emerald-400 font-semibold">
                          Série {selectedSerie} • Matière
                        </p>
                        <h2 className="text-lg sm:text-xl font-bold text-white">{openSubject}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenSubject(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-300 transition"
                      >
                        Toutes les matières
                      </button>
                    </div>

                    {coursesForOpenSubject.length === 0 ? (
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
                        <p className="text-sm text-slate-300">
                          Aucun cours publié pour <strong>{openSubject}</strong> en Série{' '}
                          {selectedSerie} pour le moment.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigateTo('tania')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Réviser {openSubject} avec Tania IA</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {coursesForOpenSubject.map((c, idx) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setOpenCourse(c)}
                            className="w-full flex items-center justify-between gap-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 text-left transition"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="w-7 h-7 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/50 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <h3 className="font-semibold text-white text-sm sm:text-base truncate">
                                  {c.title}
                                </h3>
                                <p className="text-xs text-emerald-400 font-medium mt-0.5">
                                  {c.chapter}
                                </p>
                                {c.summary && (
                                  <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                                    {c.summary}
                                  </p>
                                )}
                              </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-emerald-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h2 className="text-xl font-bold text-white">
                          Cours — Série {selectedSerie}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400">
                          Reprends un cours récent ou parcours les matières de ta série.
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-semibold text-emerald-300">
                        {serieCourses.length} {serieCourses.length > 1 ? 'cours' : 'cours'}
                      </span>
                    </div>

                    {serieCourses.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-white">Récents</h3>
                          <span className="text-[11px] text-slate-400">Derniers ajouts</span>
                        </div>
                        <div className="flex gap-3 overflow-x-auto pb-2">
                          {serieCourses.slice(0, 6).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setOpenCourse(c)}
                              className="shrink-0 w-60 text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/60 rounded-2xl p-4 flex flex-col justify-between gap-3 transition"
                            >
                              <div className="space-y-1.5">
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/40 text-[11px] font-semibold">
                                  {c.subject}
                                </span>
                                <p className="font-bold text-white text-sm line-clamp-2 pt-0.5">
                                  {c.title}
                                </p>
                                <p className="text-xs text-slate-400 line-clamp-1">{c.chapter}</p>
                              </div>
                              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
                                <span>Lire la fiche</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-white">
                          Matières — Série {selectedSerie}
                        </h3>
                        <span className="text-xs text-slate-400">
                          {allSubjectsForSerie.length} matières
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {allSubjectsForSerie.map((subj, idx) => {
                          const count = serieCourses.filter((c) =>
                            belongsToSubject(c.subject, subj)
                          ).length;

                          return (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => setOpenSubject(subj)}
                              className="w-full flex items-center justify-between gap-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 text-left transition"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <span className="w-8 h-8 rounded-xl bg-emerald-950 text-emerald-300 border border-emerald-700/40 flex items-center justify-center text-xs font-bold shrink-0">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-white text-sm sm:text-base truncate">
                                    {subj}
                                  </p>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {count} {count > 1 ? 'cours disponibles' : 'cours disponible'}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-5 h-5 text-emerald-400 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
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
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-slate-200 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                          <ReactMarkdown>{an.subject_content}</ReactMarkdown>
                        </div>
                        <details className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3.5">
                          <summary className="cursor-pointer text-sm font-medium text-emerald-300">
                            Voir le corrigé détaillé
                          </summary>
                          <div className="mt-2 text-sm text-slate-200 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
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
              <TaniaChat
                profile={profile}
                selectedSerie={selectedSerie}
                onBack={handleGoBack}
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
                      <p className="text-sm text-emerald-300 font-medium">
                        Série {profile.serie}
                        {LITERARY_SERIES.includes(profile.serie) && (profile.lv1 || profile.lv2)
                          ? ` • LV1 : ${profile.lv1 || '—'} / LV2 : ${profile.lv2 || '—'}`
                          : ''}
                      </p>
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
                    {LITERARY_SERIES.includes(editSerie) && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">LV1</label>
                          <select
                            value={editLv1}
                            onChange={(e) => setEditLv1(e.target.value as LV1)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                          >
                            {LV1_OPTIONS.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">LV2</label>
                          <select
                            value={editLv2}
                            onChange={(e) => setEditLv2(e.target.value as LV2)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                          >
                            {LV2_OPTIONS.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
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
            onOpenAudioHub={() => navigateTo('audio')}
            hasBottomNav={!isMobileChatView}
          />

          {!isMobileChatView && (
            <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-[#060d11]/95 backdrop-blur border-t border-emerald-950">
              <div className="grid grid-flow-col auto-cols-fr px-1 py-1 gap-0.5">
                {mobileNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id || (item.id === 'courses' && isRevisionSection);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'courses') {
                          setOpenSubject(null);
                          setOpenCourse(null);
                        }
                        navigateTo(item.id);
                      }}
                      className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition ${
                        active
                          ? 'text-emerald-400 bg-emerald-950/60'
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
  const [signupLv1, setSignupLv1] = useState<LV1>('Anglais');
  const [signupLv2, setSignupLv2] = useState<LV2>('Espagnol');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const openAuthModal = (mode: 'login' | 'signup' = 'login') => {
    setAuthMode(mode);
    setAuthError(null);
    setShowAuthCard(true);
  };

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
        const isLiterary = LITERARY_SERIES.includes(signupSerie);
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: phone.trim() || null,
              serie: signupSerie,
              lv1: isLiterary ? signupLv1 : null,
              lv2: isLiterary ? signupLv2 : null
            }
          }
        });
        if (error) throw error;
        if (data.session && data.user) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            email: email.trim(),
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim() || null,
            serie: signupSerie,
            lv1: isLiterary ? signupLv1 : null,
            lv2: isLiterary ? signupLv2 : null,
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
      <div className="min-h-screen bg-[#060c10] text-slate-100 flex flex-col justify-between">
        <header className="sticky top-0 z-20 bg-[#060c10]/95 backdrop-blur border-b border-emerald-950/90">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-950 border border-emerald-700/50 flex items-center justify-center text-emerald-400">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <span className="font-bold text-white text-sm tracking-tight">MonBac</span>
                <p className="text-[10px] text-emerald-300">Sénégal</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                Commencer
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-4 py-7 sm:py-11 space-y-6 flex-1">
          <section className="bg-gradient-to-br from-[#0b2720] via-[#09181c] to-[#081116] border border-emerald-500/25 rounded-2xl p-5 sm:p-8 space-y-4">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-700/40 text-emerald-300 text-xs font-semibold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tania IA • Tutrice Baccalauréat 24h/24</span>
            </button>

            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight max-w-2xl">
              Réussis ton Baccalauréat au Sénégal, série par série.
            </h1>

            <p className="text-xs sm:text-base text-slate-400 max-w-xl leading-relaxed">
              Cours structurés, annales corrigées, quiz interactifs, studio audio et{' '}
              <strong className="text-slate-200 font-semibold">Tania</strong> pour t’expliquer
              chaque exercice étape par étape.
            </p>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-[#09161b] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    Série {s}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-4 space-y-1 transition"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm pt-0.5">Cours & Résumés</h2>
              <p className="text-xs text-slate-400">Chapitres • Série {selectedSerie}</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-4 space-y-1 transition"
            >
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm pt-0.5">Annales Corrigées</h2>
              <p className="text-xs text-slate-400">Sujets & corrigés</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-4 space-y-1 transition"
            >
              <BrainCircuit className="w-4 h-4 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm pt-0.5">Quiz & Flashcards</h2>
              <p className="text-xs text-slate-400">Entraînement Bac</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-[#09161b] hover:bg-[#0d2027] border border-emerald-500/20 hover:border-emerald-400/50 rounded-2xl p-4 space-y-1 transition"
            >
              <Headphones className="w-4 h-4 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm pt-0.5">Mon Bac Audio</h2>
              <p className="text-xs text-slate-400">Capsules audio</p>
            </button>
          </section>

          <section className="bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-800/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Accès élève personnalisé • Série {selectedSerie}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                Connecte-toi ou crée ton compte pour discuter avec Tania et suivre tes révisions.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition"
              >
                <span>Créer un compte</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition"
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

                    {LITERARY_SERIES.includes(signupSerie) && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">LV1</label>
                          <select
                            value={signupLv1}
                            onChange={(e) => setSignupLv1(e.target.value as LV1)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                          >
                            {LV1_OPTIONS.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">LV2</label>
                          <select
                            value={signupLv2}
                            onChange={(e) => setSignupLv2(e.target.value as LV2)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                          >
                            {LV2_OPTIONS.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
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
