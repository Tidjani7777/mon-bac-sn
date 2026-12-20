import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  X,
  Calculator,
  FlaskConical,
  Leaf,
  Scale,
  Globe,
  Languages,
  TrendingUp
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { SUBJECTS_BY_SERIES } from './lib/seriesSubjects';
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
import { LiteraryTrackOnboarding } from './components/LiteraryTrackOnboarding';
import { ThemeToggle } from './components/ThemeToggle';
import { AudioProvider } from './contexts/AudioContext';
import { AudioHub } from './components/AudioHub';
import { MiniAudioPlayer } from './components/MiniAudioPlayer';

type SectionId =
  | 'dashboard'
  | 'courses'
  | 'literary_track'
  | 'audio'
  | 'annales'
  | 'quizzes'
  | 'flashcards'
  | 'tania'
  | 'account'
  | 'admin';

type L2SecondChoice = 'lv2' | 'economy';

interface ExtendedProfile extends UserProfile {
  classical_option?: string | null;
  l2_option?: string | null;
  include_greek_in_l1a?: boolean | null;
  economy_track?: string | null;
  literary_track_locked?: boolean | null;
}

const SERIES_LIST: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

const KEY_SUBJECTS_BY_SERIE: Record<Serie, string[]> = {
  S1: ['Mathématiques', 'Physique-Chimie', 'SVT'],
  S2: ['Mathématiques', 'Physique-Chimie', 'SVT'],
  S3: ['Mathématiques', 'Physique-Chimie', 'SVT'],
  L1: ['Philosophie', 'Français', 'Histoire-Géographie'],
  L2: ['Philosophie', 'Français', 'Histoire-Géographie'],
  "L'1": ['Philosophie', 'Français', 'Anglais'],
  G: ['Économie générale', 'Comptabilité', 'Gestion'],
  T: ['Mathématiques', 'Physique-Chimie', 'Philosophie']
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

const LANGUAGE_POOL = [
  'Anglais',
  'Espagnol',
  'Allemand',
  'Arabe',
  'Russe',
  'Portugais',
  'Italien',
  'Latin',
  'Grec'
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function getSubjectVisual(subjectName: string): {
  Icon: React.ComponentType<{ className?: string }>;
  tag: string;
} {
  const s = (subjectName || '').toLowerCase();
  if (s.includes('math')) return { Icon: Calculator, tag: 'Maths' };
  if (s.includes('phys') || s.includes('chim') || /\bpc\b/.test(s)) {
    return { Icon: FlaskConical, tag: 'PC' };
  }
  if (s.includes('svt') || s.includes('sciences de la vie')) {
    return { Icon: Leaf, tag: 'SVT' };
  }
  if (s.includes('philo')) return { Icon: Scale, tag: 'Philo' };
  if (s.includes('fran')) return { Icon: BookOpen, tag: 'Lettres' };
  if (s.includes('hist') || s.includes('géo') || s.includes('geographie')) {
    return { Icon: Globe, tag: 'HG' };
  }
  if (
    s.includes('angl') ||
    s.includes('portug') ||
    s.includes('espagn') ||
    s.includes('allem') ||
    s.includes('arab') ||
    s.includes('ital') ||
    s.includes('russe') ||
    s.includes('latin') ||
    s.includes('grec')
  ) {
    return { Icon: Languages, tag: 'Langue' };
  }
  if (
    s.includes('écon') ||
    s.includes('econ') ||
    s.includes('compt') ||
    s.includes('gest') ||
    s.includes('droit')
  ) {
    return { Icon: TrendingUp, tag: 'Gestion' };
  }
  return { Icon: BookOpen, tag: 'Bac' };
}

function isLiterarySerie(serie?: string): boolean {
  return (
    serie === 'L1' ||
    serie === 'L1A' ||
    serie === 'L1B' ||
    serie === "L'1" ||
    serie === 'L2'
  );
}

function matchesSerie(item: { serie?: string; series?: string[] }, targetSerie: Serie): boolean {
  if (Array.isArray(item.series) && item.series.length > 0) {
    return item.series.includes(targetSerie);
  }
  return item.serie === targetSerie;
}

function isEconomySubject(name: string): boolean {
  const s = name.toLowerCase().trim();
  return s.includes('écon') || s.includes('econ');
}

function belongsToSubject(courseSubject: string, targetSubject: string): boolean {
  const a = courseSubject.toLowerCase().trim();
  const b = targetSubject.toLowerCase().trim();
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  if (isEconomySubject(a) && isEconomySubject(b)) return true;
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

function getAllowedSubjectsForProfile(
  serie: Serie,
  profile: UserProfile | null
): string[] {
  const base = SUBJECTS_BY_SERIES[serie] || ['Mathématiques', 'Physique-Chimie', 'SVT'];
  if (!profile || profile.role === 'admin' || !isLiterarySerie(serie)) {
    return base;
  }

  const p = profile as ExtendedProfile;
  const chosenLanguages = new Set<string>();
  if (p.lv1) chosenLanguages.add(p.lv1);
  if (p.lv2) chosenLanguages.add(p.lv2);
  if (p.classical_option) chosenLanguages.add(p.classical_option);
  if (p.l2_option) chosenLanguages.add(p.l2_option);
  if (p.include_greek_in_l1a) chosenLanguages.add('Grec');

  const wantsEconomyInL2 =
    serie === 'L2' && (p.economy_track === 'Économie générale' || !p.lv2);

  return base.filter((subj) => {
    if (isEconomySubject(subj)) {
      return serie === 'G' || wantsEconomyInL2;
    }

    const isLangSubject = LANGUAGE_POOL.some((lang) => belongsToSubject(subj, lang));
    if (!isLangSubject) return true;
    if (chosenLanguages.size === 0) return true;

    return Array.from(chosenLanguages).some((lang) => belongsToSubject(subj, lang));
  });
}

function matchesStudentCurriculum(
  item: { subject?: string; serie?: string; series?: string[] },
  effectiveSerie: Serie,
  allowedSubjects: string[],
  isAdmin: boolean
): boolean {
  if (!matchesSerie(item, effectiveSerie)) return false;
  if (isAdmin) return true;
  const subj = (item.subject || '').trim();
  if (!subj) return false;
  return allowedSubjects.some((allowed) => belongsToSubject(subj, allowed));
}

function getAnnaleSubjectText(an: Annale): string {
  const extra = an as Annale & {
    content?: string;
    enonce?: string;
    subject_text?: string;
  };
  return (
    an.subject_content ||
    extra.content ||
    extra.enonce ||
    extra.subject_text ||
    'Contenu du sujet non renseigné.'
  );
}

function getAnnaleCorrectionText(an: Annale): string {
  const extra = an as Annale & {
    correction?: string;
    corrige?: string;
  };
  return (
    an.correction_content ||
    extra.correction ||
    extra.corrige ||
    'Corrigé non renseigné.'
  );
}

function AuthenticatedAppShell({
  profile,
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
  const [editL2SecondChoice, setEditL2SecondChoice] = useState<L2SecondChoice>(
    (profile as ExtendedProfile | null)?.economy_track === 'Économie générale'
      ? 'economy'
      : 'lv2'
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const historyDepthRef = useRef(0);
  const isPoppingRef = useRef(false);
  const initializedHistoryRef = useRef(false);
  const lastViewKeyRef = useRef<string>('');

  const isAdmin = profile?.role === 'admin';
  const effectiveSerie: Serie = isAdmin ? selectedSerie : profile?.serie || selectedSerie;

  const allowedSubjects = useMemo(
    () => getAllowedSubjectsForProfile(effectiveSerie, profile),
    [effectiveSerie, profile]
  );

  const showLiteraryTrack = useMemo(
    () => isLiterarySerie(profile?.serie || effectiveSerie),
    [profile?.serie, effectiveSerie]
  );

  const currentViewKey = useMemo(
    () =>
      [
        section,
        openSubject ?? '',
        openCourse?.id ?? '',
        activeQuizId ?? '',
        activeDeckId ?? ''
      ].join('|'),
    [section, openSubject, openCourse, activeQuizId, activeDeckId]
  );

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

  const stepBackInApp = useCallback((): boolean => {
    setStatusNote(null);

    if (section === 'courses') {
      if (openCourse) {
        setOpenCourse(null);
        return true;
      }
      if (openSubject) {
        setOpenSubject(null);
        return true;
      }
    }

    if (activeQuizId) {
      setActiveQuizId(null);
      setQuizAnswers({});
      return true;
    }

    if (activeDeckId) {
      setActiveDeckId(null);
      setCardIndex(0);
      setShowBackCard(false);
      return true;
    }

    if (navHistory.length > 0) {
      const nextStack = [...navHistory];
      const previousSection = nextStack.pop() || 'dashboard';
      setNavHistory(nextStack);
      setSection(previousSection);
      return true;
    }

    if (section !== 'dashboard') {
      setOpenCourse(null);
      setOpenSubject(null);
      setSection('dashboard');
      return true;
    }

    return false;
  }, [section, openCourse, openSubject, activeQuizId, activeDeckId, navHistory]);

  const handleGoBack = useCallback(() => {
    if (historyDepthRef.current > 0) {
      window.history.back();
    } else {
      stepBackInApp();
    }
  }, [stepBackInApp]);

  useEffect(() => {
    if (!initializedHistoryRef.current) {
      initializedHistoryRef.current = true;
      lastViewKeyRef.current = currentViewKey;
      window.history.replaceState({ monbacApp: true, depth: 0 }, '', window.location.href);
      return;
    }

    if (isPoppingRef.current) {
      isPoppingRef.current = false;
      lastViewKeyRef.current = currentViewKey;
      return;
    }

    if (lastViewKeyRef.current !== currentViewKey) {
      historyDepthRef.current += 1;
      window.history.pushState(
        { monbacApp: true, depth: historyDepthRef.current },
        '',
        window.location.href
      );
      lastViewKeyRef.current = currentViewKey;
    }
  }, [currentViewKey]);

  useEffect(() => {
    const handlePopState = () => {
      const handled = stepBackInApp();
      if (handled) {
        isPoppingRef.current = true;
        historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [stepBackInApp]);

  useEffect(() => {
    if (profile) {
      const ext = profile as ExtendedProfile;
      setEditFirstName(profile.first_name || '');
      setEditLastName(profile.last_name || '');
      setEditPhone(profile.phone || '');
      setEditSerie(profile.serie || 'S1');
      setEditLv1((profile.lv1 as LV1) || 'Anglais');
      setEditLv2((profile.lv2 as LV2) || 'Espagnol');
      setEditL2SecondChoice(ext.economy_track === 'Économie générale' ? 'economy' : 'lv2');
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
      const isL2Economy = editSerie === 'L2' && editL2SecondChoice === 'economy';
      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: editFirstName.trim(),
          last_name: editLastName.trim(),
          phone: editPhone.trim() || null,
          serie: editSerie,
          lv1: isLiterary ? editLv1 : null,
          lv2: isLiterary && !isL2Economy ? editLv2 : null,
          economy_track: isL2Economy || editSerie === 'G' ? 'Économie générale' : null,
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
    () =>
      courses.filter((c) =>
        matchesStudentCurriculum(
          c as Course & { series?: string[] },
          effectiveSerie,
          allowedSubjects,
          isAdmin
        )
      ),
    [courses, effectiveSerie, allowedSubjects, isAdmin]
  );

  // Uniquement les matières officielles de la série (Office du Bac), sans pollution externe
  const allSubjectsForSerie = useMemo(() => {
    if (isAdmin) {
      const extra = serieCourses
        .map((c) => c.subject?.trim())
        .filter((s): s is string => Boolean(s));
      return Array.from(new Set([...allowedSubjects, ...extra]));
    }
    return allowedSubjects;
  }, [allowedSubjects, serieCourses, isAdmin]);

  const coursesForOpenSubject = useMemo(() => {
    if (!openSubject) return [];
    return serieCourses.filter((c) => belongsToSubject(c.subject, openSubject));
  }, [serieCourses, openSubject]);

  const filteredAudios = useMemo(
    () => audios.filter((a) => !a.serie || a.serie === effectiveSerie),
    [audios, effectiveSerie]
  );

  const filteredAnnales = useMemo(
    () =>
      annales.filter((an) =>
        matchesStudentCurriculum(
          an as Annale & { series?: string[] },
          effectiveSerie,
          allowedSubjects,
          isAdmin
        )
      ),
    [annales, effectiveSerie, allowedSubjects, isAdmin]
  );

  const filteredQuizzes = useMemo(
    () =>
      quizzes.filter((q) =>
        matchesStudentCurriculum(
          q as Quiz & { series?: string[] },
          effectiveSerie,
          allowedSubjects,
          isAdmin
        )
      ),
    [quizzes, effectiveSerie, allowedSubjects, isAdmin]
  );

  const filteredFlashcards = useMemo(
    () =>
      flashcards.filter((f) =>
        matchesStudentCurriculum(
          f as FlashcardDeck & { series?: string[] },
          effectiveSerie,
          allowedSubjects,
          isAdmin
        )
      ),
    [flashcards, effectiveSerie, allowedSubjects, isAdmin]
  );

  const isRevisionSection =
    section === 'courses' ||
    section === 'annales' ||
    section === 'quizzes' ||
    section === 'flashcards';
  const isMobileChatView = section === 'tania';
  const showBackBar = section !== 'dashboard' && !isMobileChatView;
  const keySubjects = useMemo(() => {
    const baseKeys = KEY_SUBJECTS_BY_SERIE[effectiveSerie] || [
      'Mathématiques',
      'Physique-Chimie',
      'SVT'
    ];
    if (isAdmin) return baseKeys;
    return baseKeys.filter((subj) =>
      allowedSubjects.some((allowed) => belongsToSubject(allowed, subj))
    );
  }, [effectiveSerie, allowedSubjects, isAdmin]);

  const activeQuiz = filteredQuizzes.find((q) => q.id === activeQuizId) || null;
  const activeDeck = filteredFlashcards.find((d) => d.id === activeDeckId) || null;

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

  if (isAdmin) {
    mobileNavItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  const desktopNavItems: {
    id: SectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'courses', label: 'Cours', icon: BookOpen },
    ...(showLiteraryTrack
      ? [
          {
            id: 'literary_track' as SectionId,
            label: 'Parcours Littéraire',
            icon: GraduationCap
          }
        ]
      : []),
    { id: 'audio', label: 'Mon Bac Audio', icon: Headphones },
    { id: 'annales', label: 'Annales', icon: FileCheck2 },
    { id: 'quizzes', label: 'Quiz', icon: BrainCircuit },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
    { id: 'tania', label: 'Tania IA', icon: Sparkles },
    { id: 'account', label: 'Compte', icon: User }
  ];

  if (isAdmin) {
    desktopNavItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  return (
    <AudioProvider profile={profile}>
      {section === 'audio' ? (
        <>
          <AudioHub lessons={audios} serie={effectiveSerie} onBackToApp={handleGoBack} />
          <MiniAudioPlayer onOpenAudioHub={() => navigateTo('audio')} hasBottomNav={false} />
        </>
      ) : (
        <div
          className={`min-h-screen bg-slate-950 text-slate-100 overflow-x-clip ${
            isMobileChatView ? 'pb-16 sm:pb-16' : 'pb-28 sm:pb-16'
          }`}
        >
          <header
            className={`${
              isMobileChatView ? 'hidden sm:block' : 'block'
            } sticky top-0 z-40 bg-slate-950/95 backdrop-blur border-b border-slate-800`}
          >
            <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-white text-base tracking-tight truncate">
                  MonBac
                </span>
                {isAdmin ? (
                  <select
                    value={selectedSerie}
                    onChange={(e) => {
                      setSelectedSerie(e.target.value as Serie);
                      setOpenSubject(null);
                      setOpenCourse(null);
                      setActiveQuizId(null);
                      setActiveDeckId(null);
                    }}
                    aria-label="Choisir la série"
                    className="shrink-0 bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded-lg px-2 py-1 text-xs font-semibold"
                  >
                    {SERIES_LIST.map((s) => (
                      <option key={s} value={s} className="bg-slate-900 text-white">
                        Série {s}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="shrink-0 bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded-lg px-2 py-1 text-xs font-semibold">
                    Série {effectiveSerie}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <ThemeToggle />
                {installPrompt && (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Installer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Se déconnecter"
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 shrink-0"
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
                        if (item.id === 'courses') {
                          setOpenSubject(null);
                          setOpenCourse(null);
                        }
                        navigateTo(item.id);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-emerald-600 text-white'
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
            className={
              isMobileChatView
                ? 'max-w-6xl mx-auto px-0 sm:px-4 py-0 sm:py-6'
                : `max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-5 ${
                    showBackBar ? 'pt-14 sm:pt-6' : ''
                  }`
            }
          >
            {showBackBar && (
              <div className="section-action-bar flex items-center justify-between">
                <button
                  type="button"
                  data-back-button="true"
                  onClick={handleGoBack}
                  className="back-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-white whitespace-nowrap transition"
                >
                  <ArrowLeft className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Retour</span>
                </button>
              </div>
            )}

            {statusNote && !isMobileChatView && (
              <div className="bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 rounded-xl px-4 py-2.5 text-sm">
                {statusNote}
              </div>
            )}

            {isRevisionSection && (
              <div className="relative z-20 flex items-center gap-2 overflow-x-auto pb-1">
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
                          ? 'bg-emerald-600 border-emerald-500 text-white'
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
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white">
                    Bonjour {profile?.first_name || 'Élève'} !
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Préparation Baccalauréat • Série {effectiveSerie}
                  </p>
                </div>

                {showLiteraryTrack && (
                  <div className="bg-slate-900 border border-emerald-700/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-emerald-300">
                        Série littéraire — Langues & matières officielles
                      </p>
                      <p className="text-xs sm:text-sm text-slate-300">
                        Accède à ton espace matières (LV1/LV2, langues anciennes, options L2) verrouillé après inscription.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('literary_track')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shrink-0 transition"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>Ouvrir mon parcours</span>
                    </button>
                  </div>
                )}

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
                      onClick={() => navigateTo('tania')}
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
                      onClick={() => navigateTo('audio')}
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
                    onClick={() => navigateTo('courses', { subject: null, course: null })}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Cours — Série {effectiveSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{serieCourses.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('annales')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Annales — Série {effectiveSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredAnnales.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('quizzes')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Quiz — Série {effectiveSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredQuizzes.length}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('flashcards')}
                    className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 transition"
                  >
                    <p className="text-xs text-slate-400">Flashcards — Série {effectiveSerie}</p>
                    <p className="text-2xl font-bold text-white mt-1">{filteredFlashcards.length}</p>
                  </button>
                </div>

                <section className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-white">
                    Matières clés — Série {effectiveSerie}
                  </h2>
                  <div className="space-y-2.5">
                    {keySubjects.map((subj) => {
                      const countForSubject = serieCourses.filter((c) =>
                        belongsToSubject(c.subject, subj)
                      ).length;

                      return (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => navigateTo('courses', { subject: subj, course: null })}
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
                            <span>Voir les cours</span>
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {section === 'literary_track' && (
              <LiteraryTrackOnboarding
                profile={profile as unknown as Record<string, unknown>}
                onCompleted={() => {
                  void onRefreshData();
                  setStatusNote('Parcours littéraire validé et verrouillé.');
                }}
              />
            )}

            {section === 'courses' && (
              <div className="space-y-5">
                {openCourse ? (
                  <article className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="space-y-1 border-b border-slate-800 pb-4">
                      <p className="text-xs text-emerald-400 font-semibold">
                        {openCourse.subject} • {openCourse.chapter}
                      </p>
                      <h2 className="text-xl sm:text-2xl font-bold text-white">{openCourse.title}</h2>
                      {openCourse.summary && (
                        <p className="text-sm text-slate-400 leading-relaxed pt-1">
                          {openCourse.summary}
                        </p>
                      )}
                    </div>

                    <div className="text-[15.5px] text-slate-200 leading-relaxed space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                      <ReactMarkdown>{openCourse.content}</ReactMarkdown>
                    </div>

                    <div className="pt-4 border-t border-slate-800 flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigateTo('tania')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Poser une question à Tania</span>
                      </button>
                    </div>
                  </article>
                ) : openSubject ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-emerald-400 font-semibold">
                          Série {effectiveSerie} • Matière
                        </p>
                        <h2 className="text-xl font-bold text-white">{openSubject}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenSubject(null)}
                        className="text-xs font-semibold text-emerald-400 hover:underline"
                      >
                        Toutes les matières
                      </button>
                    </div>

                    {coursesForOpenSubject.length === 0 ? (
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
                        <p className="text-sm text-slate-300">
                          Aucun cours publié pour <strong>{openSubject}</strong> en Série{' '}
                          {effectiveSerie} pour le moment.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigateTo('tania')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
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
                            className="w-full flex items-center justify-between gap-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 text-left transition"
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
                    <div>
                      <h2 className="text-xl font-bold text-white">
                        Cours — Série {effectiveSerie}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400">
                        Reprends un cours récent ou choisis une matière officielle ci-dessous.
                      </p>
                    </div>

                    {serieCourses.length > 0 && (
                      <section className="space-y-2.5 overflow-hidden">
                        <h3 className="text-sm font-bold text-white">Récents</h3>
                        <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scroll-pt-24">
                          {serieCourses.slice(0, 6).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setOpenCourse(c)}
                              className="shrink-0 w-[82vw] max-w-[260px] snap-start text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/60 rounded-2xl p-3.5 flex flex-col justify-between gap-2 transition"
                            >
                              <div className="space-y-1">
                                <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 text-[11px] font-semibold">
                                  {c.subject}
                                </span>
                                <p className="font-bold text-white text-sm line-clamp-2 pt-0.5">
                                  {c.title}
                                </p>
                                <p className="text-xs text-slate-400 line-clamp-1">{c.chapter}</p>
                              </div>
                              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
                                <span>Lire le cours</span>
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
                          Liste des matières — Série {effectiveSerie}
                        </h3>
                        <span className="text-xs text-slate-400">
                          {allSubjectsForSerie.length} matières
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {allSubjectsForSerie.map((subj) => {
                          const count = serieCourses.filter((c) =>
                            belongsToSubject(c.subject, subj)
                          ).length;
                          const { Icon: SubjectIcon, tag } = getSubjectVisual(subj);

                          return (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => setOpenSubject(subj)}
                              className="w-full flex items-center justify-between gap-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 text-left transition"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-11 h-11 rounded-xl bg-emerald-950 text-emerald-300 border border-emerald-700/40 flex flex-col items-center justify-center shrink-0">
                                  <SubjectIcon className="w-4 h-4" />
                                  <span className="text-[9px] font-semibold leading-tight mt-0.5">
                                    {tag}
                                  </span>
                                </div>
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
                  Annales & Corrigés — Série {effectiveSerie}
                </h2>
                {filteredAnnales.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucune annale disponible pour ta série et tes matières.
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
                          <ReactMarkdown>{getAnnaleSubjectText(an)}</ReactMarkdown>
                        </div>
                        <details className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3.5">
                          <summary className="cursor-pointer text-sm font-medium text-emerald-300">
                            Voir le corrigé détaillé
                          </summary>
                          <div className="mt-2 text-sm text-slate-200 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                            <ReactMarkdown>{getAnnaleCorrectionText(an)}</ReactMarkdown>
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
                <h2 className="text-lg font-bold text-white">Quiz — Série {effectiveSerie}</h2>
                {filteredQuizzes.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucun quiz disponible pour ta série et tes matières.
                  </p>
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
                        Liste des quiz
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
                            {Array.isArray(qz.questions) ? qz.questions.length : 0} questions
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
                <h2 className="text-lg font-bold text-white">Flashcards — Série {effectiveSerie}</h2>
                {filteredFlashcards.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucun paquet de flashcards pour ta série et tes matières.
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
                        Liste des paquets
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
              <TaniaChat profile={profile} selectedSerie={effectiveSerie} onBack={handleGoBack} />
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
                        {profile.serie === 'L2' &&
                        (profile as ExtendedProfile).economy_track === 'Économie générale'
                          ? ` • LV1 : ${profile.lv1 || '—'} / Économie générale`
                          : LITERARY_SERIES.includes(profile.serie) && (profile.lv1 || profile.lv2)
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
                      <div className="space-y-2.5">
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
                          {editSerie === 'L2' ? (
                            <div>
                              <label className="block text-xs text-slate-400 mb-1">
                                2e choix L2 (Office du Bac)
                              </label>
                              <select
                                value={editL2SecondChoice}
                                onChange={(e) =>
                                  setEditL2SecondChoice(e.target.value as L2SecondChoice)
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                              >
                                <option value="lv2">LV2 (Langue)</option>
                                <option value="economy">Économie générale</option>
                              </select>
                            </div>
                          ) : (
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
                          )}
                        </div>
                        {editSerie === 'L2' && editL2SecondChoice === 'lv2' && (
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
                        )}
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

            {section === 'admin' && isAdmin && (
              <AdminDashboard
                courses={courses}
                audios={audios}
                annales={annales}
                quizzes={quizzes}
                flashcards={flashcards}
                onRefresh={onRefreshData}
              />
            )}
          </main>

          <MiniAudioPlayer
            onOpenAudioHub={() => navigateTo('audio')}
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
                        if (item.id === 'courses') {
                          setOpenSubject(null);
                          setOpenCourse(null);
                        }
                        navigateTo(item.id);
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
  const [profile, setProfile] = useState<ExtendedProfile | null>(null);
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
  const [signupL2SecondChoice, setSignupL2SecondChoice] = useState<L2SecondChoice>('lv2');
  const [signupClassicalOption, setSignupClassicalOption] = useState<string>('');
  const [signupIncludeGreekInL1A, setSignupIncludeGreekInL1A] = useState<boolean>(false);
  const [showLiteraryOnboardingModal, setShowLiteraryOnboardingModal] = useState<boolean>(false);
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
      if (!currentUserId) {
        setProfile(null);
        setCourses([]);
        setAudios([]);
        setAnnales([]);
        setQuizzes([]);
        setFlashcards([]);
        return;
      }

      const [coursesRes, audiosRes, annalesRes, quizzesRes, decksRes, cardsRes, profileRes] =
        await Promise.all([
          supabase.from('courses').select('*').order('id', { ascending: false }),
          supabase.from('audios').select('*').order('id', { ascending: false }),
          supabase.from('annales').select('*').order('id', { ascending: false }),
          supabase.from('quizzes').select('*').order('id', { ascending: false }),
          supabase.from('flashcard_decks').select('*').order('id', { ascending: false }),
          supabase.from('flashcards').select('*').order('id', { ascending: true }),
          supabase.from('profiles').select('*').eq('id', currentUserId).single()
        ]);

      if (!coursesRes.error && coursesRes.data) setCourses(coursesRes.data as Course[]);
      if (!audiosRes.error && audiosRes.data) setAudios(audiosRes.data as AudioLesson[]);
      if (!annalesRes.error && annalesRes.data) setAnnales(annalesRes.data as Annale[]);
      if (!quizzesRes.error && quizzesRes.data) setQuizzes(quizzesRes.data as Quiz[]);

      if (!decksRes.error && decksRes.data) {
        const rawCards = !cardsRes.error && Array.isArray(cardsRes.data) ? cardsRes.data : [];
        const mergedDecks = (decksRes.data as (FlashcardDeck & { cards?: unknown })[]).map((deck) => {
          const embeddedCards = Array.isArray(deck.cards) ? deck.cards : [];
          const linkedCards = (rawCards as Record<string, unknown>[])
            .filter((row) => {
              const fk = row.deck_id ?? row.flashcard_deck_id ?? row.deckId;
              return fk !== undefined && String(fk) === String(deck.id);
            })
            .map((row) => ({
              front: String(row.front ?? row.question ?? row.recto ?? ''),
              back: String(row.back ?? row.answer ?? row.verso ?? '')
            }))
            .filter((c) => c.front || c.back);

          return {
            ...deck,
            cards: linkedCards.length > 0 ? linkedCards : embeddedCards
          } as FlashcardDeck;
        });
        setFlashcards(mergedDecks);
      }

      if (!profileRes.error && profileRes.data) {
        const typedProfile = profileRes.data as ExtendedProfile;
        setProfile(typedProfile);
        setSelectedSerie(typedProfile.serie || 'S1');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      setSessionUserId(uid);
      void fetchAllData(uid);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      setSessionUserId(uid);
      if (uid) setShowAuthCard(false);
      void fetchAllData(uid);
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
        const isL2Economy = signupSerie === 'L2' && signupL2SecondChoice === 'economy';

        const trackPayload = isLiterary
          ? {
              lv1: signupLv1,
              lv2: isL2Economy ? null : signupLv2,
              economy_track: isL2Economy ? 'Économie générale' : null,
              classical_option:
                signupSerie === 'L1' || signupSerie === "L'1"
                  ? signupClassicalOption || null
                  : null,
              include_greek_in_l1a:
                signupSerie === 'L1' ? signupIncludeGreekInL1A : false
            }
          : {
              lv1: null,
              lv2: null,
              economy_track: signupSerie === 'G' ? 'Économie générale' : null,
              classical_option: null,
              include_greek_in_l1a: false
            };

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: phone.trim() || null,
              serie: signupSerie,
              ...trackPayload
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
            ...trackPayload,
            role: 'student'
          });
        }

        if (isLiterary) {
          setShowLiteraryOnboardingModal(true);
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
    setShowLiteraryOnboardingModal(false);
  };

  if (!loading && !sessionUserId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between overflow-x-hidden">
        <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur border-b border-slate-800/80">
          <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 shrink-0 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <GraduationCap className="w-4 h-4" />
              </div>
              <span className="font-bold text-white text-sm sm:text-base tracking-tight truncate">
                MonBac
              </span>
              <span className="hidden sm:inline-flex shrink-0 px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-xs font-medium">
                Sénégal
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="shrink-0 whitespace-nowrap px-2.5 py-1.5 sm:px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="shrink-0 whitespace-nowrap px-2.5 py-1.5 sm:px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                Commencer
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-4 py-8 sm:py-12 space-y-8 flex-1">
          <section className="space-y-4">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-700/40 text-emerald-300 text-xs font-medium transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tania IA • Tutrice Baccalauréat 24h/24</span>
            </button>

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
                      openAuthModal('login');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white'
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
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <BookOpen className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Cours & Résumés</h2>
              <p className="text-xs text-slate-400">Chapitres clairs pour Série {selectedSerie}</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <FileCheck2 className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Annales Corrigées</h2>
              <p className="text-xs text-slate-400">Sujets & corrigés détaillés</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <BrainCircuit className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Quiz & Flashcards</h2>
              <p className="text-xs text-slate-400">Entraînement rapide & mémorisation</p>
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-left bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-700/50 rounded-2xl p-4 space-y-1.5 transition"
            >
              <Headphones className="w-5 h-5 text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Mon Bac Audio</h2>
              <p className="text-xs text-slate-400">Lecture continue même hors écran audio</p>
            </button>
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
                onClick={() => openAuthModal('signup')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition"
              >
                <span>Créer un compte</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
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
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto my-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 relative box-border">
              <button
                type="button"
                onClick={() => setShowAuthCard(false)}
                aria-label="Fermer"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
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
                    : `Inscris-toi pour la Série ${signupSerie} et accède aux matières officielles.`}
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
                      <div className="space-y-2.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                        <p className="text-[11px] font-semibold text-emerald-300">
                          Options officielles Série {signupSerie}
                        </p>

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

                          {signupSerie === 'L2' ? (
                            <div>
                              <label className="block text-xs text-slate-400 mb-1">
                                2e choix L2
                              </label>
                              <select
                                value={signupL2SecondChoice}
                                onChange={(e) =>
                                  setSignupL2SecondChoice(e.target.value as L2SecondChoice)
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                              >
                                <option value="lv2">LV2 (Langue)</option>
                                <option value="economy">Économie générale</option>
                              </select>
                            </div>
                          ) : (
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
                          )}
                        </div>

                        {signupSerie === 'L2' && signupL2SecondChoice === 'lv2' && (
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
                        )}

                        {(signupSerie === 'L1' || signupSerie === "L'1") && (
                          <div>
                            <label className="block text-xs text-slate-400 mb-1">
                              Langue ancienne (optionnel)
                            </label>
                            <select
                              value={signupClassicalOption}
                              onChange={(e) => setSignupClassicalOption(e.target.value)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                            >
                              <option value="">Aucune</option>
                              <option value="Latin">Latin</option>
                              <option value="Grec">Grec</option>
                            </select>
                          </div>
                        )}

                        {signupSerie === 'L1' && (
                          <label className="flex items-center gap-2 text-xs text-slate-300">
                            <input
                              type="checkbox"
                              checked={signupIncludeGreekInL1A}
                              onChange={(e) => setSignupIncludeGreekInL1A(e.target.checked)}
                              className="rounded border-slate-700 bg-slate-950 text-emerald-600"
                            />
                            <span>Inclure le Grec (parcours L1A)</span>
                          </label>
                        )}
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
    <>
      <AuthenticatedAppShell
        profile={profile}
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

      {showLiteraryOnboardingModal &&
        profile &&
        isLiterarySerie(profile.serie) &&
        !profile.literary_track_locked && (
          <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <LiteraryTrackOnboarding
                profile={profile as unknown as Record<string, unknown>}
                onCompleted={() => {
                  setShowLiteraryOnboardingModal(false);
                  void fetchAllData(sessionUserId);
                }}
              />
            </div>
          </div>
        )}
    </>
  );
}

export default App;
