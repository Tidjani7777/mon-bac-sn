import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  Headphones,
  FileCheck2,
  BrainCircuit,
  Layers,
  Sparkles,
  ShieldCheck,
  LogOut,
  Download,
  WifiOff,
  CheckCircle2,
  LayoutDashboard,
  UserCircle2,
  Phone,
  Mail,
  Save,
  RotateCcw,
  UserCog,
  X
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import {
  UserProfile,
  Course,
  AudioLesson,
  Annale,
  Quiz,
  Flashcard,
  UserProgress
} from './types';
import { usePWAInstall } from './hooks/usePWAInstall';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { TaniaChat } from './components/TaniaChat';
import { QuizRunner } from './components/QuizRunner';
import { FlashcardDeck } from './components/FlashcardDeck';
import { AdminDashboard } from './components/AdminDashboard';

type ActiveSection =
  | 'overview'
  | 'courses'
  | 'audio'
  | 'annales'
  | 'quizzes'
  | 'flashcards'
  | 'tania'
  | 'account'
  | 'admin';

type ProfileWithExtras = UserProfile & { phone?: string; email?: string };

const OFFLINE_CACHE_KEY = 'monbac_offline_cache_v1';

export default function App() {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileWithExtras | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);

  const [section, setSection] = useState<ActiveSection>('overview');
  const [courses, setCourses] = useState<Course[]>([]);
  const [audios, setAudios] = useState<AudioLesson[]>([]);
  const [annales, setAnnales] = useState<Annale[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [progress, setProgress] = useState<UserProgress[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);

  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [selectedAnnale, setSelectedAnnale] = useState<Annale | null>(null);
  const [showCorrection, setShowCorrection] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editFirstName, setEditFirstName] = useState('');
  const [editSerie, setEditSerie] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [accountStatusMsg, setAccountStatusMsg] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const { isInstalled, isOnline, showIOSGuide, setShowIOSGuide, triggerInstall } = usePWAInstall();

  useEffect(() => {
    try {
      const cached = localStorage.getItem(OFFLINE_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.profile) setProfile(parsed.profile);
        if (parsed.userEmail) setUserEmail(parsed.userEmail);
        if (parsed.courses) setCourses(parsed.courses);
        if (parsed.audios) setAudios(parsed.audios);
        if (parsed.annales) setAnnales(parsed.annales);
        if (parsed.quizzes) setQuizzes(parsed.quizzes);
        if (parsed.flashcards) setFlashcards(parsed.flashcards);
      }
    } catch {
      // Ignore cache error
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoadingAuth(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id || null;
      const email = data.session?.user?.email || '';
      setSessionUserId(uid);
      if (email) setUserEmail(email);
      if (!uid) setLoadingAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id || null;
      const email = session?.user?.email || '';
      setSessionUserId(uid);
      if (email) setUserEmail(email);
      if (!uid) {
        setProfile(null);
        setLoadingAuth(false);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const fetchAllData = async (uid: string) => {
    setLoadingAuth(true);
    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .single();

      if (prof) {
        const typedProf = prof as ProfileWithExtras;
        setProfile(typedProf);
        setEditFirstName(typedProf.first_name || '');
        setEditSerie(typedProf.serie || 'S1');
        setEditPhone(typedProf.phone || '');
        if (typedProf.email) setUserEmail(typedProf.email);
      }

      const [cRes, aRes, anRes, qRes, fRes, pRes] = await Promise.all([
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('audio_lessons').select('*').order('created_at', { ascending: false }),
        supabase.from('annales').select('*').order('year', { ascending: false }),
        supabase.from('quizzes').select('*').order('created_at', { ascending: false }),
        supabase.from('flashcards').select('*').order('created_at', { ascending: false }),
        supabase.from('user_progress').select('*').eq('user_id', uid)
      ]);

      const cData = (cRes.data || []) as Course[];
      const aData = (aRes.data || []) as AudioLesson[];
      const anData = (anRes.data || []) as Annale[];
      const qData = (qRes.data || []) as Quiz[];
      const fData = (fRes.data || []) as Flashcard[];
      const pData = (pRes.data || []) as UserProgress[];

      setCourses(cData);
      setAudios(aData);
      setAnnales(anData);
      setQuizzes(qData);
      setFlashcards(fData);
      setProgress(pData);

      if (prof?.role === 'admin') {
        const { data: stData } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });
        setStudents((stData || []) as UserProfile[]);
      }

      localStorage.setItem(
        OFFLINE_CACHE_KEY,
        JSON.stringify({
          profile: prof,
          userEmail,
          courses: cData,
          audios: aData,
          annales: anData,
          quizzes: qData,
          flashcards: fData
        })
      );
    } catch {
      // Offline fallback
    } finally {
      setLoadingAuth(false);
    }
  };

  useEffect(() => {
    if (sessionUserId) {
      fetchAllData(sessionUserId);
    }
  }, [sessionUserId]);

  const recordProgress = async (
    itemType: UserProgress['item_type'],
    itemId: string,
    score?: number
  ) => {
    if (!profile) return;
    const entry: UserProgress = {
      user_id: profile.id,
      item_type: itemType,
      item_id: itemId,
      score,
      completed: true
    };
    setProgress((prev) => {
      const filtered = prev.filter((p) => !(p.item_type === itemType && p.item_id === itemId));
      return [...filtered, entry];
    });
    if (isOnline) {
      await supabase.from('user_progress').upsert(entry, {
        onConflict: 'user_id,item_type,item_id'
      });
    }
  };

  const handleSaveBackupNow = async () => {
    if (!profile) return;
    setSavingAccount(true);
    setAccountStatusMsg(null);
    try {
      localStorage.setItem(
        OFFLINE_CACHE_KEY,
        JSON.stringify({
          profile,
          userEmail,
          courses,
          audios,
          annales,
          quizzes,
          flashcards,
          progress
        })
      );
      if (isOnline && progress.length > 0) {
        await supabase.from('user_progress').upsert(progress, {
          onConflict: 'user_id,item_type,item_id'
        });
      }
      setAccountStatusMsg('Sauvegarde effectuée avec succès.');
    } catch {
      setAccountStatusMsg('Impossible de sauvegarder pour le moment.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleRestoreBackup = async () => {
    if (!sessionUserId) return;
    setSavingAccount(true);
    setAccountStatusMsg(null);
    try {
      await fetchAllData(sessionUserId);
      setAccountStatusMsg('Données récupérées à jour.');
    } catch {
      setAccountStatusMsg('Erreur lors de la récupération.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingAccount(true);
    setAccountStatusMsg(null);
    try {
      const nextFirstName = editFirstName.trim() || profile.first_name;
      const nextSerie = ((editSerie.trim() || profile.serie) as UserProfile['serie']);
      const nextPhone = editPhone.trim();

      if (isOnline) {
        await supabase
          .from('profiles')
          .update({
            first_name: nextFirstName,
            serie: nextSerie,
            phone: nextPhone
          })
          .eq('id', profile.id);
      }

      const nextProfile: ProfileWithExtras = {
        ...profile,
        first_name: nextFirstName,
        serie: nextSerie,
        phone: nextPhone
      };
      setProfile(nextProfile);
      setIsEditingProfile(false);
      setAccountStatusMsg('Profil mis à jour.');
    } catch {
      setAccountStatusMsg('Mise à jour impossible.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem(OFFLINE_CACHE_KEY);
    setSessionUserId(null);
    setProfile(null);
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <GraduationCap className="w-12 h-12 text-emerald-400 animate-bounce" />
          <p className="text-base sm:text-lg text-slate-200 font-medium">
            Chargement de ton espace MonBac...
          </p>
        </div>
      </div>
    );
  }

  if (!sessionUserId || !profile) {
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onInstallApp={triggerInstall}
          isInstalled={isInstalled}
        />
        {authModalMode && (
          <AuthModal
            mode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            onSwitchMode={(m) => setAuthModalMode(m)}
          />
        )}
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg text-slate-900">Installer MonBac sur ton appareil</h3>
                <button onClick={() => setShowIOSGuide(false)} className="p-1.5">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                - Sur <strong>iPhone / Safari</strong> : appuie sur le bouton <strong>Partager</strong> en bas puis choisis <strong>« Sur l&apos;écran d&apos;accueil »</strong>.
                <br />
                <br />- Sur <strong>Android / Chrome / PC</strong> : clique sur l&apos;icône d&apos;installation dans la barre d&apos;adresse du navigateur.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-3 rounded-xl bg-emerald-600 text-white text-base font-bold"
              >
                Compris !
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  const navItems: { id: ActiveSection; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Accueil', icon: LayoutDashboard },
    { id: 'courses', label: 'Cours', icon: BookOpen },
    { id: 'annales', label: 'Annales', icon: FileCheck2 },
    { id: 'quizzes', label: 'Quiz', icon: BrainCircuit },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
    { id: 'audio', label: 'Audio', icon: Headphones },
    { id: 'tania', label: 'Tania IA', icon: Sparkles },
    { id: 'account', label: 'Compte', icon: UserCircle2 }
  ];

  if (profile.role === 'admin') {
    navItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  const getChapterOrder = (chapter?: string | null, fallbackIndex = 999): number => {
    if (!chapter) return fallbackIndex;
    const match = chapter.match(/(?:chapitre|ch\.?|leçon)?\s*(\d+)/i);
    return match ? parseInt(match[1], 10) : fallbackIndex;
  };

  const formatChapterLabel = (chapter: string | null | undefined, index: number): string => {
    const clean = (chapter || '').trim();
    if (!clean) return `Chapitre ${index + 1}`;
    if (/^(chapitre|ch\.?)\s*\d+/i.test(clean)) return clean;
    const numMatch = clean.match(/^(\d+)\s*[-–:.]\s*(.+)$/);
    if (numMatch) return `Chapitre ${numMatch[1]} — ${numMatch[2]}`;
    return `Chapitre ${index + 1} — ${clean}`;
  };

  const displayPhone = profile.phone || editPhone || 'Non renseigné';
  const displayEmail = userEmail || profile.email || 'Non renseigné';

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-base pb-20 sm:pb-8">
      <header className="sticky top-0 z-30 bg-indigo-700 text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="truncate">
              <div className="font-bold text-lg leading-tight truncate">
                Monbac{' '}
                <span className="font-normal text-indigo-100">
                  · {navItems.find((n) => n.id === section)?.label || 'Accueil'}
                </span>
              </div>
              <div className="text-xs sm:text-sm text-indigo-100 truncate">
                Série {profile.serie}
                {profile.lv1 ? ` • ${profile.lv1}/${profile.lv2}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400/25 text-amber-100 text-xs sm:text-sm font-semibold">
                <WifiOff className="w-4 h-4" />
                Hors ligne
              </span>
            )}
            {!isInstalled && (
              <button
                onClick={triggerInstall}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-semibold transition"
              >
                <Download className="w-4 h-4" />
                Installer l&apos;app
              </button>
            )}
            <button
              onClick={() => setSection('account')}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
              title="Mon compte"
            >
              <UserCircle2 className="w-6 h-6" />
            </button>
          </div>
        </div>

        <nav className="hidden sm:block bg-indigo-800/95 border-t border-indigo-600/50 overflow-x-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1.5 py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setSelectedSubject(null);
                    setSelectedCourse(null);
                    setSelectedAnnale(null);
                    setActiveQuiz(null);
                    setAccountStatusMsg(null);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-indigo-800 shadow-sm'
                      : 'text-indigo-100 hover:text-white hover:bg-indigo-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Bon courage {profile.first_name} !
                </h1>
                <p className="text-base text-slate-600 leading-relaxed">
                  Ton espace est configuré pour la <strong>Série {profile.serie}</strong>
                  {profile.lv1 ? ` (LV1 : ${profile.lv1}, LV2 : ${profile.lv2})` : ''}.
                </p>
              </div>
              <button
                onClick={() => setSection('tania')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-indigo-600 text-white text-base font-bold hover:bg-indigo-700 transition"
              >
                <Sparkles className="w-5 h-5" />
                Discuter avec Tania
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                onClick={() => setSection('courses')}
                className="cursor-pointer bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-400 transition"
              >
                <div className="text-sm font-semibold text-slate-500">Cours disponibles</div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1">{courses.length}</div>
              </div>
              <div
                onClick={() => setSection('audio')}
                className="cursor-pointer bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-400 transition"
              >
                <div className="text-sm font-semibold text-slate-500">Capsules Audio</div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-1">{audios.length}</div>
              </div>
              <div
                onClick={() => setSection('annales')}
                className="cursor-pointer bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-400 transition"
              >
                <div className="text-sm font-semibold text-slate-500">Annales & Quiz</div>
                <div className="text-3xl font-extrabold text-amber-600 mt-1">
                  {annales.length + quizzes.length}
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="text-sm font-semibold text-slate-500">Activités validées</div>
                <div className="text-3xl font-extrabold text-indigo-600 mt-1">{progress.length}</div>
              </div>
            </div>
          </div>
        )}

        {section === 'courses' && (
          <div className="space-y-4">
            {selectedCourse ? (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5">
                <button
                  onClick={() => setSelectedCourse(null)}
                  className="text-base font-bold text-indigo-700 hover:underline py-1"
                >
                  ← Retour aux chapitres
                </button>
                <div>
                  <span className="text-sm font-bold px-3.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                    {selectedCourse.subject}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-3 leading-snug">
                    {selectedCourse.title}
                  </h2>
                  {selectedCourse.chapter && (
                    <p className="text-sm sm:text-base text-slate-500 mt-1">{selectedCourse.chapter}</p>
                  )}
                </div>
                <div className="text-base sm:text-lg text-slate-800 whitespace-pre-wrap leading-relaxed border-t border-slate-100 pt-5">
                  {selectedCourse.content}
                </div>
                <button
                  onClick={() => recordProgress('course', selectedCourse.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 text-white text-base font-bold hover:bg-emerald-700 transition"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  Marquer ce cours comme révisé
                </button>
              </div>
            ) : selectedSubject ? (
              (() => {
                const subjectCourses = courses
                  .filter((c) => (c.subject || 'Autres').trim() === selectedSubject)
                  .slice()
                  .sort((a, b) => getChapterOrder(a.chapter) - getChapterOrder(b.chapter));

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <button
                        onClick={() => setSelectedSubject(null)}
                        className="text-base font-bold text-indigo-700 hover:underline py-1"
                      >
                        ← Retour aux matières
                      </button>
                      <span className="text-sm font-bold px-3.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                        {selectedSubject}
                      </span>
                    </div>

                    <h2 className="text-2xl font-bold text-slate-900">
                      Chapitres — {selectedSubject}
                    </h2>

                    {subjectCourses.length === 0 ? (
                      <div className="bg-white p-6 rounded-2xl border border-slate-200 text-base text-slate-500">
                        Aucun chapitre disponible pour cette matière pour le moment.
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        {subjectCourses.map((course, idx) => {
                          const chapterHeading = formatChapterLabel(course.chapter, idx);
                          const isDone = progress.some(
                            (p) => p.item_type === 'course' && p.item_id === course.id && p.completed
                          );
                          return (
                            <div
                              key={course.id}
                              onClick={() => setSelectedCourse(course)}
                              className="cursor-pointer bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 hover:border-indigo-500 transition flex items-center justify-between gap-4 shadow-sm"
                            >
                              <div className="space-y-1.5">
                                <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-indigo-700">
                                  {chapterHeading}
                                </div>
                                <h3 className="font-bold text-slate-900 text-lg sm:text-xl leading-snug">
                                  {course.title}
                                </h3>
                                <p className="text-sm sm:text-base text-slate-600 line-clamp-2 leading-relaxed">
                                  {course.summary || course.content}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {isDone && (
                                  <span className="text-xs sm:text-sm font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700">
                                    Révisé
                                  </span>
                                )}
                                <span className="text-xl font-bold text-slate-400">→</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              (() => {
                const subjectsMap = new Map<string, number>();
                courses.forEach((c) => {
                  const subj = (c.subject || 'Autres').trim();
                  subjectsMap.set(subj, (subjectsMap.get(subj) || 0) + 1);
                });
                const subjects = Array.from(subjectsMap.entries());

                return (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900">Choisis une matière</h2>
                      <p className="text-base text-slate-600 mt-1">
                        Sélectionne une matière pour accéder à ses chapitres numérotés.
                      </p>
                    </div>

                    {subjects.length === 0 ? (
                      <div className="bg-white p-6 rounded-2xl border border-slate-200 text-base text-slate-500">
                        Aucun cours publié pour le moment.
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {subjects.map(([subj, count]) => (
                          <div
                            key={subj}
                            onClick={() => setSelectedSubject(subj)}
                            className="cursor-pointer bg-white p-6 rounded-2xl border border-slate-200 hover:border-indigo-500 transition space-y-2.5 shadow-sm"
                          >
                            <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700">
                              Matière
                            </span>
                            <h3 className="font-bold text-slate-900 text-xl">{subj}</h3>
                            <p className="text-sm sm:text-base font-semibold text-indigo-700">
                              {count} {count > 1 ? 'chapitres / fiches' : 'chapitre / fiche'} →
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        )}

        {section === 'audio' && (
          <div className="grid sm:grid-cols-2 gap-4">
            {audios.length === 0 && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 text-base text-slate-500">
                Aucune capsule audio publiée pour le moment.
              </div>
            )}
            {audios.map((audio) => (
              <div key={audio.id} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700">
                    {audio.subject}
                  </span>
                  <span className="text-sm text-slate-500">{audio.duration}</span>
                </div>
                <h3 className="font-bold text-slate-900 text-lg">{audio.title}</h3>
                <audio
                  controls
                  src={audio.audio_url}
                  onEnded={() => recordProgress('audio', audio.id)}
                  className="w-full h-11"
                />
                {audio.transcript && (
                  <p className="text-sm sm:text-base text-slate-700 whitespace-pre-wrap pt-2 border-t border-slate-100 leading-relaxed">
                    {audio.transcript}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {section === 'annales' && (
          <div>
            {selectedAnnale ? (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 space-y-5 shadow-sm">
                <button
                  onClick={() => {
                    setSelectedAnnale(null);
                    setShowCorrection(false);
                  }}
                  className="text-base font-bold text-indigo-700 hover:underline py-1"
                >
                  ← Retour aux annales
                </button>
                <div>
                  <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-amber-50 text-amber-800">
                    {selectedAnnale.subject} • {selectedAnnale.year} ({selectedAnnale.session})
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 mt-3 leading-snug">
                    {selectedAnnale.title}
                  </h2>
                </div>
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-base text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {selectedAnnale.subject_content}
                </div>
                <button
                  onClick={() => {
                    setShowCorrection(!showCorrection);
                    recordProgress('annale', selectedAnnale.id);
                  }}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-slate-900 text-white text-base font-bold"
                >
                  {showCorrection ? 'Masquer le corrigé' : 'Afficher le corrigé détaillé'}
                </button>
                {showCorrection && (
                  <div className="p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-base text-emerald-950 whitespace-pre-wrap leading-relaxed">
                    {selectedAnnale.correction_content}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {annales.map((an) => (
                  <div
                    key={an.id}
                    onClick={() => setSelectedAnnale(an)}
                    className="cursor-pointer bg-white p-6 rounded-2xl border border-slate-200 hover:border-amber-400 transition space-y-2 shadow-sm"
                  >
                    <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-amber-50 text-amber-800">
                      {an.subject} • {an.year}
                    </span>
                    <h3 className="font-bold text-slate-900 text-lg leading-snug">{an.title}</h3>
                    <p className="text-sm sm:text-base text-slate-600">{an.session}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'quizzes' && (
          <div>
            {activeQuiz ? (
              <QuizRunner
                quiz={activeQuiz}
                onComplete={(id, score) => recordProgress('quiz', id, score)}
                onBack={() => setActiveQuiz(null)}
              />
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => setActiveQuiz(q)}
                    className="cursor-pointer bg-white p-6 rounded-2xl border border-slate-200 hover:border-purple-400 transition space-y-2 shadow-sm"
                  >
                    <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-purple-50 text-purple-700">
                      {q.subject}
                    </span>
                    <h3 className="font-bold text-slate-900 text-lg leading-snug">{q.title}</h3>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{q.description}</p>
                    <div className="text-sm sm:text-base font-bold text-indigo-700 pt-1">
                      {q.questions?.length || 0} questions → Lancer
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'flashcards' && (
          <FlashcardDeck
            cards={flashcards}
            onMarkKnown={(cardId) => recordProgress('flashcard', cardId)}
          />
        )}

        {section === 'tania' && <TaniaChat profile={profile} />}

        {section === 'account' && (
          <div className="max-w-xl mx-auto">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5">
              <h2 className="text-2xl font-bold text-slate-900">Mon compte</h2>

              <div className="p-5 rounded-2xl bg-indigo-50/80 border border-indigo-100 space-y-2">
                <div className="font-bold text-lg text-slate-900">{profile.first_name}</div>
                <div className="text-base font-medium text-slate-700">Série {profile.serie}</div>
                <div className="flex items-center gap-2 text-base text-slate-700 pt-1">
                  <Phone className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{displayPhone}</span>
                </div>
                <div className="flex items-center gap-2 text-base text-slate-700">
                  <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="break-all">{displayEmail}</span>
                </div>
              </div>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Tes progrès, notes et brouillons sont sauvegardés automatiquement. Tu les retrouves sur tous tes appareils en te connectant.
              </p>

              {accountStatusMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm sm:text-base font-semibold text-emerald-800">
                  {accountStatusMsg}
                </div>
              )}

              {isEditingProfile ? (
                <form onSubmit={handleUpdateProfile} className="space-y-4 pt-1">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Prénom / Nom
                    </label>
                    <input
                      type="text"
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Série (ex: S1, S2, L1, L2...)
                    </label>
                    <input
                      type="text"
                      value={editSerie}
                      onChange={(e) => setEditSerie(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Numéro de téléphone
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+221 77 000 00 00"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base text-slate-900"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={savingAccount}
                      className="px-5 py-3 rounded-xl bg-indigo-600 text-white text-base font-bold hover:bg-indigo-700"
                    >
                      Enregistrer
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="px-5 py-3 rounded-xl bg-slate-100 text-slate-700 text-base font-semibold hover:bg-slate-200"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={handleSaveBackupNow}
                    disabled={savingAccount}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-indigo-600 text-white text-base font-bold hover:bg-indigo-700 transition"
                  >
                    <Save className="w-4 h-4" />
                    Sauvegarder maintenant
                  </button>
                  <button
                    onClick={handleRestoreBackup}
                    disabled={savingAccount}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-base font-semibold hover:bg-slate-50 transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Récupérer ma sauvegarde
                  </button>
                  <button
                    onClick={() => setIsEditingProfile(true)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-base font-semibold hover:bg-slate-50 transition"
                  >
                    <UserCog className="w-4 h-4" />
                    Modifier mon profil
                  </button>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white border border-slate-300 text-rose-600 text-base font-semibold hover:bg-rose-50 transition"
                  >
                    <LogOut className="w-4 h-4" />
                    Se déconnecter
                  </button>
                </div>
              )}

              <p className="text-xs sm:text-sm text-slate-500 text-center leading-relaxed pt-1">
                Sur un téléphone ou un ordinateur partagé, déconnecte-toi toujours : cela efface tes données de cet appareil après les avoir sauvegardées.
              </p>
            </div>
          </div>
        )}

        {section === 'admin' && profile.role === 'admin' && (
          <AdminDashboard
            courses={courses}
            audios={audios}
            annales={annales}
            quizzes={quizzes}
            flashcards={flashcards}
            students={students}
            onRefresh={() => fetchAllData(profile.id)}
          />
        )}
      </main>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-lg overflow-x-auto">
        <div className="flex items-center justify-around px-1 py-1.5 min-w-max w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSection(item.id);
                  setSelectedSubject(null);
                  setSelectedCourse(null);
                  setSelectedAnnale(null);
                  setActiveQuiz(null);
                  setAccountStatusMsg(null);
                }}
                className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl min-w-[68px] transition ${
                  active ? 'text-indigo-700 font-bold' : 'text-slate-600 font-medium'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-indigo-700' : 'text-slate-500'}`} />
                <span className="text-xs mt-1 leading-none whitespace-nowrap">{item.label}</span>
                {active && <span className="w-6 h-0.5 bg-amber-500 rounded-full mt-1" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
