import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Save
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

type SectionId =
  | 'dashboard'
  | 'courses'
  | 'audios'
  | 'annales'
  | 'quizzes'
  | 'flashcards'
  | 'tania'
  | 'account'
  | 'admin';

const SERIES_LIST: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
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

  const [section, setSection] = useState<SectionId>('dashboard');
  const [selectedSerie, setSelectedSerie] = useState<Serie>('S1');
  const [loading, setLoading] = useState(true);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Formulaire d'authentification / inscription
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [signupSerie, setSignupSerie] = useState<Serie>('S1');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Édition du profil
  const [editMode, setEditMode] = useState(false);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSerie, setEditSerie] = useState<Serie>('S1');
  const [savingProfile, setSavingProfile] = useState(false);

  // Installation PWA
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const fetchAllData = useCallback(async (currentUserId?: string | null) => {
    setLoading(true);
    try {
      const [coursesRes, audiosRes, annalesRes, quizzesRes, decksRes] = await Promise.all([
        supabase.from('courses').select('*').order('chapter_order', { ascending: true }),
        supabase.from('audios').select('*').order('created_at', { ascending: false }),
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
          setEditFirstName(typedProfile.first_name || '');
          setEditLastName(typedProfile.last_name || '');
          setEditPhone(typedProfile.phone || '');
          setEditSerie(typedProfile.serie || 'S1');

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
      await fetchAllData(profile.id);
      setEditMode(false);
      setStatusNote('Profil mis à jour avec succès.');
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Impossible de mettre à jour le profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSection('dashboard');
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const filteredCourses = useMemo(
    () => courses.filter((c) => c.serie === selectedSerie),
    [courses, selectedSerie]
  );
  const filteredAudios = useMemo(
    () => audios.filter((a) => a.serie === selectedSerie),
    [audios, selectedSerie]
  );
  const filteredAnnales = useMemo(
    () => annales.filter((an) => an.serie === selectedSerie),
    [annales, selectedSerie]
  );
  const filteredQuizzes = useMemo(
    () => quizzes.filter((q) => q.serie === selectedSerie),
    [quizzes, selectedSerie]
  );
  const filteredFlashcards = useMemo(
    () => flashcards.filter((f) => f.serie === selectedSerie),
    [flashcards, selectedSerie]
  );

  const navItems: { id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'courses', label: 'Cours', icon: BookOpen },
    { id: 'audios', label: 'Mon Bac Audio', icon: Headphones },
    { id: 'annales', label: 'Annales', icon: FileCheck2 },
    { id: 'quizzes', label: 'Quiz', icon: BrainCircuit },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
    { id: 'tania', label: 'Tania IA', icon: Sparkles },
    { id: 'account', label: 'Compte', icon: User }
  ];

  if (profile?.role === 'admin') {
    navItems.push({ id: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  if (!loading && !sessionUserId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-bold text-white">MonBac Sénégal</h1>
            <p className="text-xs text-slate-400">
              Prépare ton Baccalauréat série par série avec cours, annales, quiz et Tania IA.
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
                authMode === 'login' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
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
                authMode === 'signup' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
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
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm transition"
            >
              {authBusy ? 'Chargement...' : authMode === 'login' ? 'Se connecter' : 'Créer mon compte'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20 sm:pb-8">
      <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-base">MonBac</span>
                <select
                  value={selectedSerie}
                  onChange={(e) => setSelectedSerie(e.target.value as Serie)}
                  aria-label="Choisir la série"
                  className="bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded-lg px-2 py-0.5 text-xs font-medium"
                >
                  {SERIES_LIST.map((s) => (
                    <option key={s} value={s} className="bg-slate-900 text-white">
                      Série {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              onClick={handleSignOut}
              title="Se déconnecter"
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="hidden sm:block border-t border-slate-800/70 bg-slate-900/40">
          <div className="max-w-6xl mx-auto px-4 flex items-center gap-1 overflow-x-auto py-1.5">
            {navItems.map((item) => {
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

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {statusNote && (
          <div className="bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 rounded-xl px-4 py-2.5 text-sm">
            {statusNote}
          </div>
        )}

        {section === 'dashboard' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Cours — Série {selectedSerie}</p>
              <p className="text-2xl font-bold text-white mt-1">{filteredCourses.length}</p>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Annales — Série {selectedSerie}</p>
              <p className="text-2xl font-bold text-white mt-1">{filteredAnnales.length}</p>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Quiz — Série {selectedSerie}</p>
              <p className="text-2xl font-bold text-white mt-1">{filteredQuizzes.length}</p>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Flashcards — Série {selectedSerie}</p>
              <p className="text-2xl font-bold text-white mt-1">{filteredFlashcards.length}</p>
            </div>
          </div>
        )}

        {section === 'courses' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-white">Cours — Série {selectedSerie}</h2>
            {filteredCourses.length === 0 ? (
              <p className="text-sm text-slate-400">Aucun cours disponible pour cette série pour le moment.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCourses.map((c) => (
                  <article
                    key={c.id}
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-2"
                  >
                    <p className="text-xs text-emerald-400 font-medium">
                      {c.subject} • {c.chapter}
                    </p>
                    <h3 className="font-semibold text-white">{c.title}</h3>
                    <p className="text-xs text-slate-400">{c.summary}</p>
                    <div className="pt-2 text-sm text-slate-200 whitespace-pre-line border-t border-slate-800">
                      {c.content}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'audios' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-white">Mon Bac Audio — Série {selectedSerie}</h2>
            {filteredAudios.length === 0 ? (
              <p className="text-sm text-slate-400">Aucune leçon audio disponible pour cette série.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAudios.map((a) => {
                  const publicUrl = supabase.storage.from('audios').getPublicUrl(a.audio_path).data.publicUrl;
                  return (
                    <div
                      key={a.id}
                      className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <div>
                        <p className="text-xs text-emerald-400">
                          {a.subject} • {a.duration}
                        </p>
                        <h3 className="font-semibold text-white">{a.title}</h3>
                      </div>
                      <audio controls src={publicUrl} className="w-full" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {section === 'annales' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-white">Annales & Corrigés — Série {selectedSerie}</h2>
            {filteredAnnales.length === 0 ? (
              <p className="text-sm text-slate-400">Aucune annale disponible pour cette série.</p>
            ) : (
              <div className="space-y-4">
                {filteredAnnales.map((an) => (
                  <article
                    key={an.id}
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3"
                  >
                    <div>
                      <p className="text-xs text-emerald-400">
                        {an.subject} • Session {an.year}
                      </p>
                      <h3 className="font-semibold text-white text-base">{an.title}</h3>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 text-sm text-slate-200 whitespace-pre-line">
                      {an.subject_content}
                    </div>
                    <details className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3.5">
                      <summary className="cursor-pointer text-sm font-medium text-emerald-300">
                        Voir le corrigé détaillé
                      </summary>
                      <div className="mt-2 text-sm text-slate-200 whitespace-pre-line">
                        {an.correction_content}
                      </div>
                    </details>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'quizzes' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-white">Quiz — Série {selectedSerie}</h2>
            {filteredQuizzes.length === 0 ? (
              <p className="text-sm text-slate-400">Aucun quiz disponible pour cette série.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredQuizzes.map((qz) => (
                  <div
                    key={qz.id}
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-2"
                  >
                    <p className="text-xs text-emerald-400">{qz.subject}</p>
                    <h3 className="font-semibold text-white">{qz.title}</h3>
                    <p className="text-xs text-slate-400">{qz.questions?.length || 0} questions</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'flashcards' && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-white">Flashcards — Série {selectedSerie}</h2>
            {filteredFlashcards.length === 0 ? (
              <p className="text-sm text-slate-400">Aucun paquet de flashcards pour cette série.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredFlashcards.map((d) => (
                  <div
                    key={d.id}
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-2"
                  >
                    <p className="text-xs text-emerald-400">{d.subject}</p>
                    <h3 className="font-semibold text-white">{d.title}</h3>
                    <p className="text-xs text-slate-400">{d.cards?.length || 0} cartes</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'tania' && <TaniaChat profile={profile} />}

        {section === 'account' && profile && (
          <div className="max-w-xl mx-auto bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
            <h2 className="text-lg font-bold text-white">Mon compte</h2>

            {!editMode ? (
              <div className="space-y-4">
                <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-2xl p-4 space-y-1.5">
                  <p className="font-semibold text-white text-base">
                    {profile.first_name} {profile.last_name}
                  </p>
                  <p className="text-sm text-emerald-300">Série {profile.serie}</p>
                  <p className="text-sm text-slate-300">
                    {profile.phone ? profile.phone : 'Non renseigné'}
                  </p>
                  <p className="text-sm text-slate-400">{profile.email}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fetchAllData(profile.id)}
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
                    onClick={handleSignOut}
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
            onRefreshData={() => fetchAllData(profile.id)}
          />
        )}
      </main>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-900 border-t border-slate-800 shadow-lg overflow-x-auto">
        <div className="flex items-center justify-around px-1 py-1.5 min-w-max w-full">
          {navItems.map((item) => {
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
                className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-medium ${
                  active ? 'text-emerald-400 bg-emerald-950/50' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
