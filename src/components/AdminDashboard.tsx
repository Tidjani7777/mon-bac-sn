import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  Users,
  BookOpen,
  Headphones,
  FileCheck2,
  BrainCircuit,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  generateQuizWithAI,
  generateCourseWithAI,
  generateAnnaleCorrectionWithAI,
  generateFlashcardsWithAI
} from '../lib/ai';
import type {
  Course,
  AudioLesson,
  Annale,
  Quiz,
  FlashcardDeck,
  QuizQuestion,
  UserProfile,
  Serie
} from '../types';

interface AdminDashboardProps {
  courses: Course[];
  audios: AudioLesson[];
  annales: Annale[];
  quizzes: Quiz[];
  flashcardDecks: FlashcardDeck[];
  profiles: UserProfile[];
  onRefreshData: () => Promise<void>;
}

type AdminTab = 'courses' | 'audios' | 'annales' | 'quizzes' | 'flashcards' | 'users';
type DeletableTab = Exclude<AdminTab, 'users'>;

const SERIES_OPTIONS: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

const ALL_SUBJECTS: string[] = [
  'Mathématiques',
  'Physique-Chimie',
  'SVT',
  'Philosophie',
  'Français',
  'Histoire-Géographie',
  'Économie / Gestion',
  'Langues (LV1 / LV2)'
];

const SUBJECTS_BY_SERIE: Record<string, string[]> = {
  S1: ['Mathématiques', 'Physique-Chimie', 'SVT', 'Philosophie', 'Français', 'Histoire-Géographie'],
  S2: ['Mathématiques', 'Physique-Chimie', 'SVT', 'Philosophie', 'Français', 'Histoire-Géographie'],
  S3: ['Mathématiques', 'Physique-Chimie', 'Philosophie', 'Français', 'Histoire-Géographie'],
  L1: ['Français', 'Philosophie', 'Histoire-Géographie', 'Langues (LV1 / LV2)'],
  L2: ['Philosophie', 'Histoire-Géographie', 'Français', 'Langues (LV1 / LV2)'],
  "L'1": ['Français', 'Philosophie', 'Histoire-Géographie', 'Langues (LV1 / LV2)'],
  G: ['Économie / Gestion', 'Mathématiques', 'Français', 'Philosophie', 'Histoire-Géographie'],
  T: ['Mathématiques', 'Physique-Chimie', 'Philosophie', 'Français', 'Histoire-Géographie']
};

function getSubjectsForSeries(selectedSeries: Serie[]): string[] {
  if (!selectedSeries.length) return ALL_SUBJECTS;
  const merged = new Set<string>();
  for (const s of selectedSeries) {
    for (const sub of SUBJECTS_BY_SERIE[s] || ALL_SUBJECTS) {
      merged.add(sub);
    }
  }
  return Array.from(merged);
}

function toggleInList<T extends string>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function parseDurationToSeconds(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  const parts = cleaned.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

interface BulkBarProps {
  label: string;
  totalCount: number;
  selectedIds: string[];
  disabled: boolean;
  onToggleAll: () => void;
  onDeleteSelected: () => void;
}

const BulkSelectionBar: React.FC<BulkBarProps> = ({
  label,
  totalCount,
  selectedIds,
  disabled,
  onToggleAll,
  onDeleteSelected
}) => {
  if (totalCount === 0) return null;
  const allSelected = totalCount > 0 && selectedIds.length === totalCount;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2">
      <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={onToggleAll}
          disabled={disabled}
          className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
        />
        <span>
          {selectedIds.length > 0
            ? `${selectedIds.length} ${label} sélectionné${selectedIds.length > 1 ? 's' : ''}`
            : `Tout sélectionner (${totalCount})`}
        </span>
      </label>

      {selectedIds.length > 0 && (
        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-700/60 text-red-300 text-xs font-semibold transition disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Supprimer ({selectedIds.length})</span>
        </button>
      )}
    </div>
  );
};

interface MultiPickerProps {
  selectedSeries: Serie[];
  onChangeSeries: (next: Serie[]) => void;
  selectedSubjects: string[];
  onChangeSubjects: (next: string[]) => void;
}

const MultiSeriesSubjectsPicker: React.FC<MultiPickerProps> = ({
  selectedSeries,
  onChangeSeries,
  selectedSubjects,
  onChangeSubjects
}) => {
  const availableSubjects = getSubjectsForSeries(selectedSeries);

  const handleToggleSerie = (serie: Serie) => {
    const nextSeries = toggleInList(selectedSeries, serie);
    onChangeSeries(nextSeries);
    const allowed = new Set(getSubjectsForSeries(nextSeries));
    const filteredSubs = selectedSubjects.filter((sub) => allowed.has(sub));
    if (filteredSubs.length > 0) {
      onChangeSubjects(filteredSubs);
    } else if (nextSeries.length > 0) {
      onChangeSubjects([getSubjectsForSeries(nextSeries)[0]]);
    } else {
      onChangeSubjects([]);
    }
  };

  const handleToggleAllSeries = () => {
    if (selectedSeries.length === SERIES_OPTIONS.length) {
      onChangeSeries([]);
      onChangeSubjects([]);
    } else {
      onChangeSeries([...SERIES_OPTIONS]);
      if (selectedSubjects.length === 0) {
        onChangeSubjects([ALL_SUBJECTS[0]]);
      }
    }
  };

  return (
    <div className="space-y-4 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-300">
            Séries concernées ({selectedSeries.length} sélectionnée{selectedSeries.length > 1 ? 's' : ''})
          </label>
          <button
            type="button"
            onClick={handleToggleAllSeries}
            className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
          >
            {selectedSeries.length === SERIES_OPTIONS.length ? 'Tout décocher' : 'Toutes les séries'}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SERIES_OPTIONS.map((s) => {
            const active = selectedSeries.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => handleToggleSerie(s)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-300">
          Matière(s) concernée(s) ({selectedSubjects.length} sélectionnée{selectedSubjects.length > 1 ? 's' : ''})
        </label>
        <div className="flex flex-wrap gap-1.5">
          {availableSubjects.map((sub) => {
            const active = selectedSubjects.includes(sub);
            return (
              <button
                key={sub}
                type="button"
                onClick={() => onChangeSubjects(toggleInList(selectedSubjects, sub))}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {sub}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  courses,
  audios,
  annales,
  quizzes,
  flashcardDecks,
  profiles,
  onRefreshData
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sélection multiple par onglet
  const [selectedIdsByTab, setSelectedIdsByTab] = useState<Record<DeletableTab, string[]>>({
    courses: [],
    audios: [],
    annales: [],
    quizzes: [],
    flashcards: []
  });

  // Formulaire Cours
  const [courseTitle, setCourseTitle] = useState('');
  const [courseChapter, setCourseChapter] = useState('');
  const [courseChapterOrder, setCourseChapterOrder] = useState(1);
  const [courseSeries, setCourseSeries] = useState<Serie[]>(['S1']);
  const [courseSubjects, setCourseSubjects] = useState<string[]>(['Mathématiques']);
  const [courseSummary, setCourseSummary] = useState('');
  const [courseContent, setCourseContent] = useState('');
  const [courseAiTopic, setCourseAiTopic] = useState('');

  // Formulaire Audio
  const [audioTitle, setAudioTitle] = useState('');
  const [audioSubject, setAudioSubject] = useState('Philosophie');
  const [audioSerie, setAudioSerie] = useState<Serie>('S1');
  const [audioDuration, setAudioDuration] = useState('08:30');
  const [audioFile, setAudioFile] = useState<File | null>(null);

  // Formulaire Annale
  const [annaleTitle, setAnnaleTitle] = useState('');
  const [annaleSeries, setAnnaleSeries] = useState<Serie[]>(['S1']);
  const [annaleSubjects, setAnnaleSubjects] = useState<string[]>(['Mathématiques']);
  const [annaleYear, setAnnaleYear] = useState<number>(2025);
  const [annaleSubjectContent, setAnnaleSubjectContent] = useState('');
  const [annaleCorrectionContent, setAnnaleCorrectionContent] = useState('');
  const [annaleAiTopic, setAnnaleAiTopic] = useState('');

  // Formulaire Quiz
  const [quizTitle, setQuizTitle] = useState('');
  const [quizSeries, setQuizSeries] = useState<Serie[]>(['S1']);
  const [quizSubjects, setQuizSubjects] = useState<string[]>(['SVT']);
  const [quizAiTopic, setQuizAiTopic] = useState('');
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([
    {
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: ''
    }
  ]);

  // Formulaire Flashcards
  const [deckTitle, setDeckTitle] = useState('');
  const [deckSeries, setDeckSeries] = useState<Serie[]>(['S1']);
  const [deckSubjects, setDeckSubjects] = useState<string[]>(['Histoire-Géographie']);
  const [deckAiTopic, setDeckAiTopic] = useState('');
  const [cards, setCards] = useState<{ front: string; back: string }[]>([
    { front: '', back: '' }
  ]);

  // Nettoyer les IDs supprimés ou obsolètes quand les listes changent
  useEffect(() => {
    setSelectedIdsByTab((prev) => ({
      courses: prev.courses.filter((id) => courses.some((c) => c.id === id)),
      audios: prev.audios.filter((id) => audios.some((a) => a.id === id)),
      annales: prev.annales.filter((id) => annales.some((an) => an.id === id)),
      quizzes: prev.quizzes.filter((id) => quizzes.some((q) => q.id === id)),
      flashcards: prev.flashcards.filter((id) => flashcardDecks.some((d) => d.id === id))
    }));
  }, [courses, audios, annales, quizzes, flashcardDecks]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
  };

  const toggleItemSelection = (tab: DeletableTab, id: string) => {
    setSelectedIdsByTab((prev) => ({
      ...prev,
      [tab]: toggleInList(prev[tab], id)
    }));
  };

  const toggleSelectAllForTab = (tab: DeletableTab, allIds: string[]) => {
    setSelectedIdsByTab((prev) => ({
      ...prev,
      [tab]: prev[tab].length === allIds.length ? [] : allIds
    }));
  };

  const handleBulkDelete = async (tab: DeletableTab) => {
    const ids = selectedIdsByTab[tab];
    if (!ids.length) return;

    setBusy(true);
    setStatusMsg(null);
    try {
      if (tab === 'audios') {
        const targets = audios.filter((a) => ids.includes(a.id));
        const paths = targets
          .map((a) => a.audio_path)
          .filter((p): p is string => Boolean(p));
        if (paths.length > 0) {
          const { error: storageErr } = await supabase.storage.from('audios').remove(paths);
          if (storageErr) throw storageErr;
        }
        const { error } = await supabase.from('audio_lessons').delete().in('id', ids);
        if (error) throw error;
      } else {
        const tableMap: Record<Exclude<DeletableTab, 'audios'>, string> = {
          courses: 'courses',
          annales: 'annales',
          quizzes: 'quizzes',
          flashcards: 'flashcard_decks'
        };
        const { error } = await supabase.from(tableMap[tab]).delete().in('id', ids);
        if (error) throw error;
      }

      setSelectedIdsByTab((prev) => ({ ...prev, [tab]: [] }));
      await onRefreshData();
      notify('ok', `${ids.length} élément${ids.length > 1 ? 's supprimés' : ' supprimé'}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression groupée impossible.');
    } finally {
      setBusy(false);
    }
  };

  const validateSelection = (seriesList: Serie[], subjectsList: string[]): boolean => {
    if (!seriesList.length) {
      notify('err', 'Sélectionne au moins une série.');
      return false;
    }
    if (!subjectsList.length) {
      notify('err', 'Sélectionne au moins une matière.');
      return false;
    }
    return true;
  };

  // --- COURS ---
  const handleGenerateCourseAI = async () => {
    const topic = courseAiTopic.trim() || courseTitle.trim();
    if (!topic) {
      notify('err', 'Indique un thème ou un titre pour générer le cours avec l’IA.');
      return;
    }
    const targetSerie = courseSeries[0] || 'S1';
    const targetSubject = courseSubjects[0] || 'Mathématiques';
    setAiBusy(true);
    setStatusMsg(null);
    try {
      const res = await generateCourseWithAI(targetSubject, topic, targetSerie);
      setCourseTitle(res.title);
      setCourseChapter(res.chapter);
      setCourseSummary(res.summary);
      setCourseContent(res.content);
      notify('ok', 'Fiche de cours générée par l’IA. Vérifie puis publie.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur génération IA.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseTitle.trim() || !courseContent.trim()) {
      notify('err', 'Le titre et le contenu du cours sont obligatoires.');
      return;
    }
    if (!validateSelection(courseSeries, courseSubjects)) return;

    setBusy(true);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from('courses').insert({
        title: courseTitle.trim(),
        chapter: courseChapter.trim() || 'Chapitre général',
        chapter_order: Number(courseChapterOrder) || 1,
        subject: courseSubjects.join(', '),
        subjects: courseSubjects,
        serie: courseSeries[0],
        series: courseSeries,
        summary: courseSummary.trim() || courseTitle.trim(),
        content: courseContent.trim()
      });
      if (error) throw error;
      setCourseTitle('');
      setCourseChapter('');
      setCourseSummary('');
      setCourseContent('');
      setCourseAiTopic('');
      await onRefreshData();
      notify('ok', 'Cours publié avec succès.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur lors de la publication.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCourse = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.from('courses').delete().eq('id', id);
      if (error) throw error;
      await onRefreshData();
      notify('ok', 'Cours supprimé.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  // --- AUDIO ---
  const handleAddAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioTitle.trim() || !audioFile) {
      notify('err', 'Renseigne un titre et sélectionne un fichier audio (MP3/M4A/WAV).');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const safeName = audioFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${audioSerie}/${Date.now()}_${safeName}`;

      const { error: uploadErr } = await supabase.storage
        .from('audios')
        .upload(filePath, audioFile, { upsert: false });
      if (uploadErr) throw uploadErr;

      const formattedDuration = audioDuration.trim() || '05:00';
      const durationSeconds = parseDurationToSeconds(formattedDuration);

      const { error: dbErr } = await supabase.from('audio_lessons').insert({
        title: audioTitle.trim(),
        subject: audioSubject,
        serie: audioSerie,
        duration: formattedDuration,
        duration_seconds: durationSeconds,
        audio_path: filePath
      });
      if (dbErr) throw dbErr;

      setAudioTitle('');
      setAudioDuration('08:30');
      setAudioFile(null);
      await onRefreshData();
      notify('ok', 'Leçon audio publiée.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur upload audio.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAudio = async (audio: AudioLesson) => {
    setBusy(true);
    try {
      if (audio.audio_path) {
        const { error: storageErr } = await supabase.storage.from('audios').remove([audio.audio_path]);
        if (storageErr) throw storageErr;
      }
      const { error } = await supabase.from('audio_lessons').delete().eq('id', audio.id);
      if (error) throw error;
      await onRefreshData();
      notify('ok', 'Audio supprimé.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression audio impossible.');
    } finally {
      setBusy(false);
    }
  };

  // --- ANNALES ---
  const handleGenerateAnnaleAI = async () => {
    const topic = annaleAiTopic.trim() || annaleTitle.trim();
    if (!topic && annaleSubjectContent.trim().length < 16) {
      notify('err', 'Saisis un sujet d’examen ou un thème pour générer le corrigé avec l’IA.');
      return;
    }
    const targetSerie = annaleSeries[0] || 'S1';
    const targetSubject = annaleSubjects[0] || 'Mathématiques';
    setAiBusy(true);
    setStatusMsg(null);
    try {
      const res = await generateAnnaleCorrectionWithAI(
        targetSubject,
        targetSerie,
        annaleSubjectContent.trim() || undefined,
        topic || undefined
      );
      if (!annaleTitle.trim()) setAnnaleTitle(res.title);
      if (!annaleSubjectContent.trim()) setAnnaleSubjectContent(res.subject_content);
      setAnnaleCorrectionContent(res.correction_content);
      notify('ok', 'Corrigé d’annale généré par l’IA.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur génération annale.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddAnnale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annaleTitle.trim() || !annaleSubjectContent.trim() || !annaleCorrectionContent.trim()) {
      notify('err', 'Remplis le titre, l’énoncé du sujet et le corrigé.');
      return;
    }
    if (!validateSelection(annaleSeries, annaleSubjects)) return;

    setBusy(true);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from('annales').insert({
        title: annaleTitle.trim(),
        subject: annaleSubjects.join(', '),
        subjects: annaleSubjects,
        serie: annaleSeries[0],
        series: annaleSeries,
        year: Number(annaleYear) || 2025,
        subject_content: annaleSubjectContent.trim(),
        correction_content: annaleCorrectionContent.trim()
      });
      if (error) throw error;
      setAnnaleTitle('');
      setAnnaleSubjectContent('');
      setAnnaleCorrectionContent('');
      setAnnaleAiTopic('');
      await onRefreshData();
      notify('ok', 'Annale publiée.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur publication annale.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAnnale = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.from('annales').delete().eq('id', id);
      if (error) throw error;
      await onRefreshData();
      notify('ok', 'Annale supprimée.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  // --- QUIZ ---
  const handleGenerateQuizAI = async () => {
    const topic = quizAiTopic.trim() || quizTitle.trim();
    if (!topic) {
      notify('err', 'Indique un thème pour générer le quiz avec l’IA.');
      return;
    }
    const targetSerie = quizSeries[0] || 'S1';
    const targetSubject = quizSubjects[0] || 'SVT';
    setAiBusy(true);
    setStatusMsg(null);
    try {
      const generated = await generateQuizWithAI(targetSubject, topic, targetSerie);
      if (!quizTitle.trim()) setQuizTitle(`Quiz ${targetSubject} — ${topic}`);
      setQuizQuestions(generated);
      notify('ok', `${generated.length} questions générées par l’IA.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur génération quiz.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuestions = quizQuestions.filter(
      (q) => q.question.trim() && q.options.every((opt) => opt.trim())
    );
    if (!quizTitle.trim() || cleanQuestions.length === 0) {
      notify('err', 'Renseigne un titre et au moins une question complète avec 4 choix.');
      return;
    }
    if (!validateSelection(quizSeries, quizSubjects)) return;

    setBusy(true);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from('quizzes').insert({
        title: quizTitle.trim(),
        subject: quizSubjects.join(', '),
        subjects: quizSubjects,
        serie: quizSeries[0],
        series: quizSeries,
        questions: cleanQuestions
      });
      if (error) throw error;
      setQuizTitle('');
      setQuizAiTopic('');
      setQuizQuestions([{ question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }]);
      await onRefreshData();
      notify('ok', 'Quiz publié.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur publication quiz.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuiz = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.from('quizzes').delete().eq('id', id);
      if (error) throw error;
      await onRefreshData();
      notify('ok', 'Quiz supprimé.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  // --- FLASHCARDS ---
  const handleGenerateFlashcardsAI = async () => {
    const topic = deckAiTopic.trim() || deckTitle.trim();
    if (!topic) {
      notify('err', 'Indique un thème pour générer des flashcards avec l’IA.');
      return;
    }
    const targetSerie = deckSeries[0] || 'S1';
    const targetSubject = deckSubjects[0] || 'Histoire-Géographie';
    setAiBusy(true);
    setStatusMsg(null);
    try {
      const generated = await generateFlashcardsWithAI(targetSubject, topic, targetSerie);
      if (!deckTitle.trim()) setDeckTitle(`Fiches ${targetSubject} — ${topic}`);
      setCards(generated);
      notify('ok', `${generated.length} cartes générées par l’IA.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur génération flashcards.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCards = cards.filter((c) => c.front.trim() && c.back.trim());
    if (!deckTitle.trim() || cleanCards.length === 0) {
      notify('err', 'Renseigne un titre et au moins une carte recto/verso.');
      return;
    }
    if (!validateSelection(deckSeries, deckSubjects)) return;

    setBusy(true);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from('flashcard_decks').insert({
        title: deckTitle.trim(),
        subject: deckSubjects.join(', '),
        subjects: deckSubjects,
        serie: deckSeries[0],
        series: deckSeries,
        cards: cleanCards
      });
      if (error) throw error;
      setDeckTitle('');
      setDeckAiTopic('');
      setCards([{ front: '', back: '' }]);
      await onRefreshData();
      notify('ok', 'Paquet de flashcards publié.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Erreur publication flashcards.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDeck = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.from('flashcard_decks').delete().eq('id', id);
      if (error) throw error;
      await onRefreshData();
      notify('ok', 'Paquet supprimé.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'courses', label: 'Cours', icon: <BookOpen className="w-4 h-4" />, count: courses.length },
    { id: 'audios', label: 'Audios', icon: <Headphones className="w-4 h-4" />, count: audios.length },
    { id: 'annales', label: 'Annales', icon: <FileCheck2 className="w-4 h-4" />, count: annales.length },
    { id: 'quizzes', label: 'Quiz', icon: <BrainCircuit className="w-4 h-4" />, count: quizzes.length },
    { id: 'flashcards', label: 'Flashcards', icon: <Layers className="w-4 h-4" />, count: flashcardDecks.length },
    { id: 'users', label: 'Élèves', icon: <Users className="w-4 h-4" />, count: profiles.length }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
        <div>
          <h2 className="text-lg font-bold text-white">Espace Administrateur MonBac</h2>
          <p className="text-xs text-slate-400">
            Publie, génère ou supprime (à l’unité ou en cochant plusieurs éléments) pour le Baccalauréat au Sénégal.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setStatusMsg(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 border border-slate-700/70'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {typeof t.count === 'number' && (
                <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px]">{t.count}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
              : 'bg-red-950/60 border-red-800/70 text-red-200'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* COURS */}
      {activeTab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddCourse}
            className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Ajouter un cours</h3>

            <MultiSeriesSubjectsPicker
              selectedSeries={courseSeries}
              onChangeSeries={setCourseSeries}
              selectedSubjects={courseSubjects}
              onChangeSubjects={setCourseSubjects}
            />

            <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-3 space-y-2">
              <label className="block text-xs font-medium text-emerald-300">
                Génération IA (optionnel) — Thème du chapitre
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={courseAiTopic}
                  onChange={(e) => setCourseAiTopic(e.target.value)}
                  placeholder="Ex: Suites numériques, La conscience, Mitose..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateCourseAI}
                  disabled={aiBusy || busy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium shrink-0"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Générer</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Titre de la leçon</label>
              <input
                type="text"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Chapitre</label>
                <input
                  type="text"
                  value={courseChapter}
                  onChange={(e) => setCourseChapter(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Ordre</label>
                <input
                  type="number"
                  min={1}
                  value={courseChapterOrder}
                  onChange={(e) => setCourseChapterOrder(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Résumé court</label>
              <input
                type="text"
                value={courseSummary}
                onChange={(e) => setCourseSummary(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Contenu détaillé</label>
              <textarea
                rows={7}
                value={courseContent}
                onChange={(e) => setCourseContent(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy || aiBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publier le cours</span>
            </button>
          </form>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-white">Cours publiés ({courses.length})</h3>
            <BulkSelectionBar
              label="cours"
              totalCount={courses.length}
              selectedIds={selectedIdsByTab.courses}
              disabled={busy}
              onToggleAll={() => toggleSelectAllForTab('courses', courses.map((c) => c.id))}
              onDeleteSelected={() => void handleBulkDelete('courses')}
            />
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {courses.map((c) => {
                const checked = selectedIdsByTab.courses.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-3 border rounded-xl p-3 transition ${
                      checked
                        ? 'bg-red-950/20 border-red-800/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection('courses', c.id)}
                        disabled={busy}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{c.title}</p>
                        <p className="text-xs text-slate-400">
                          Séries {(c as Course & { series?: string[] }).series?.join(', ') || c.serie} • {c.subject} • {c.chapter}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteCourse(c.id)}
                      disabled={busy}
                      aria-label="Supprimer le cours"
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-900 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AUDIOS */}
      {activeTab === 'audios' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddAudio}
            className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Ajouter une leçon audio</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Série</label>
                <select
                  value={audioSerie}
                  onChange={(e) => {
                    const s = e.target.value as Serie;
                    setAudioSerie(s);
                    setAudioSubject(getSubjectsForSeries([s])[0]);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {SERIES_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      Série {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Matière</label>
                <select
                  value={audioSubject}
                  onChange={(e) => setAudioSubject(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {getSubjectsForSeries([audioSerie]).map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Titre de l’audio</label>
              <input
                type="text"
                value={audioTitle}
                onChange={(e) => setAudioTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Durée (ex: 08:30)</label>
                <input
                  type="text"
                  value={audioDuration}
                  onChange={(e) => setAudioDuration(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Fichier audio</label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publier l’audio</span>
            </button>
          </form>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-white">Audios publiés ({audios.length})</h3>
            <BulkSelectionBar
              label="audio"
              totalCount={audios.length}
              selectedIds={selectedIdsByTab.audios}
              disabled={busy}
              onToggleAll={() => toggleSelectAllForTab('audios', audios.map((a) => a.id))}
              onDeleteSelected={() => void handleBulkDelete('audios')}
            />
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {audios.map((a) => {
                const checked = selectedIdsByTab.audios.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`flex items-center justify-between gap-3 border rounded-xl p-3 transition ${
                      checked
                        ? 'bg-red-950/20 border-red-800/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection('audios', a.id)}
                        disabled={busy}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{a.title}</p>
                        <p className="text-xs text-slate-400">
                          Série {a.serie} • {a.subject} • {a.duration}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteAudio(a)}
                      disabled={busy}
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-900 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ANNALES */}
      {activeTab === 'annales' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddAnnale}
            className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Ajouter une annale & son corrigé</h3>

            <MultiSeriesSubjectsPicker
              selectedSeries={annaleSeries}
              onChangeSeries={setAnnaleSeries}
              selectedSubjects={annaleSubjects}
              onChangeSubjects={setAnnaleSubjects}
            />

            <div>
              <label className="block text-xs text-slate-400 mb-1">Année</label>
              <input
                type="number"
                value={annaleYear}
                onChange={(e) => setAnnaleYear(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-3 space-y-2">
              <label className="block text-xs font-medium text-emerald-300">
                Génération IA du corrigé (ou d’un sujet type Bac)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={annaleAiTopic}
                  onChange={(e) => setAnnaleAiTopic(e.target.value)}
                  placeholder="Ex: Nombres complexes, Liberté et déterminisme..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateAnnaleAI}
                  disabled={aiBusy || busy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium shrink-0"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Générer</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Titre de l’annale</label>
              <input
                type="text"
                value={annaleTitle}
                onChange={(e) => setAnnaleTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Énoncé du sujet</label>
              <textarea
                rows={4}
                value={annaleSubjectContent}
                onChange={(e) => setAnnaleSubjectContent(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Corrigé détaillé</label>
              <textarea
                rows={6}
                value={annaleCorrectionContent}
                onChange={(e) => setAnnaleCorrectionContent(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy || aiBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publier l’annale</span>
            </button>
          </form>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-white">Annales publiées ({annales.length})</h3>
            <BulkSelectionBar
              label="annale"
              totalCount={annales.length}
              selectedIds={selectedIdsByTab.annales}
              disabled={busy}
              onToggleAll={() => toggleSelectAllForTab('annales', annales.map((an) => an.id))}
              onDeleteSelected={() => void handleBulkDelete('annales')}
            />
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {annales.map((an) => {
                const checked = selectedIdsByTab.annales.includes(an.id);
                return (
                  <div
                    key={an.id}
                    className={`flex items-center justify-between gap-3 border rounded-xl p-3 transition ${
                      checked
                        ? 'bg-red-950/20 border-red-800/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection('annales', an.id)}
                        disabled={busy}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{an.title}</p>
                        <p className="text-xs text-slate-400">
                          Séries {(an as Annale & { series?: string[] }).series?.join(', ') || an.serie} • {an.subject} • {an.year}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnale(an.id)}
                      disabled={busy}
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-900 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* QUIZ */}
      {activeTab === 'quizzes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddQuiz}
            className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Créer un quiz</h3>

            <MultiSeriesSubjectsPicker
              selectedSeries={quizSeries}
              onChangeSeries={setQuizSeries}
              selectedSubjects={quizSubjects}
              onChangeSubjects={setQuizSubjects}
            />

            <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-3 space-y-2">
              <label className="block text-xs font-medium text-emerald-300">
                Génération IA d’un QCM (5 questions)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quizAiTopic}
                  onChange={(e) => setQuizAiTopic(e.target.value)}
                  placeholder="Ex: Dérivation, Guerre froide, Génétique..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateQuizAI}
                  disabled={aiBusy || busy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium shrink-0"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Générer</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Titre du quiz</label>
              <input
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {quizQuestions.map((q, qIdx) => (
                <div key={qIdx} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-400">Question {qIdx + 1}</span>
                    {quizQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuizQuestions(quizQuestions.filter((_, i) => i !== qIdx))}
                        className="text-xs text-red-400 hover:text-red-300"
                      >
                        Supprimer
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) => {
                      const copy = [...quizQuestions];
                      copy[qIdx] = { ...copy[qIdx], question: e.target.value };
                      setQuizQuestions(copy);
                    }}
                    placeholder={`Énoncé de la question ${qIdx + 1}`}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <input
                        key={oIdx}
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const copy = [...quizQuestions];
                          const nextOpts = [...copy[qIdx].options];
                          nextOpts[oIdx] = e.target.value;
                          copy[qIdx] = { ...copy[qIdx], options: nextOpts };
                          setQuizQuestions(copy);
                        }}
                        placeholder={`Choix ${oIdx + 1}`}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">Bonne réponse :</label>
                    <select
                      value={q.correctIndex}
                      onChange={(e) => {
                        const copy = [...quizQuestions];
                        copy[qIdx] = { ...copy[qIdx], correctIndex: Number(e.target.value) };
                        setQuizQuestions(copy);
                      }}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      <option value={0}>Choix 1</option>
                      <option value={1}>Choix 2</option>
                      <option value={2}>Choix 3</option>
                      <option value={3}>Choix 4</option>
                    </select>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setQuizQuestions((prev) => [
                    ...prev,
                    { question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }
                  ])
                }
                className="w-full py-2 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500 text-xs font-medium text-emerald-400"
              >
                + Ajouter une question
              </button>
            </div>

            <button
              type="submit"
              disabled={busy || aiBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publier le quiz</span>
            </button>
          </form>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-white">Quiz publiés ({quizzes.length})</h3>
            <BulkSelectionBar
              label="quiz"
              totalCount={quizzes.length}
              selectedIds={selectedIdsByTab.quizzes}
              disabled={busy}
              onToggleAll={() => toggleSelectAllForTab('quizzes', quizzes.map((qz) => qz.id))}
              onDeleteSelected={() => void handleBulkDelete('quizzes')}
            />
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {quizzes.map((qz) => {
                const checked = selectedIdsByTab.quizzes.includes(qz.id);
                return (
                  <div
                    key={qz.id}
                    className={`flex items-center justify-between gap-3 border rounded-xl p-3 transition ${
                      checked
                        ? 'bg-red-950/20 border-red-800/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection('quizzes', qz.id)}
                        disabled={busy}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{qz.title}</p>
                        <p className="text-xs text-slate-400">
                          Séries {(qz as Quiz & { series?: string[] }).series?.join(', ') || qz.serie} • {qz.subject} • {qz.questions?.length || 0} questions
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(qz.id)}
                      disabled={busy}
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-900 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddDeck}
            className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Créer un paquet de flashcards</h3>

            <MultiSeriesSubjectsPicker
              selectedSeries={deckSeries}
              onChangeSeries={setDeckSeries}
              selectedSubjects={deckSubjects}
              onChangeSubjects={setDeckSubjects}
            />

            <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-3 space-y-2">
              <label className="block text-xs font-medium text-emerald-300">
                Génération IA de flashcards (6 cartes)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deckAiTopic}
                  onChange={(e) => setDeckAiTopic(e.target.value)}
                  placeholder="Ex: Décolonisation, Probabilités, État..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateFlashcardsAI}
                  disabled={aiBusy || busy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium shrink-0"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Générer</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Titre du paquet</label>
              <input
                type="text"
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
              {cards.map((c, idx) => (
                <div key={idx} className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                  <input
                    type="text"
                    value={c.front}
                    onChange={(e) => {
                      const copy = [...cards];
                      copy[idx] = { ...copy[idx], front: e.target.value };
                      setCards(copy);
                    }}
                    placeholder={`Recto ${idx + 1}`}
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={c.back}
                    onChange={(e) => {
                      const copy = [...cards];
                      copy[idx] = { ...copy[idx], back: e.target.value };
                      setCards(copy);
                    }}
                    placeholder={`Verso ${idx + 1}`}
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  {cards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCards(cards.filter((_, i) => i !== idx))}
                      aria-label="Supprimer la carte"
                      className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setCards((prev) => [...prev, { front: '', back: '' }])}
                className="w-full py-2 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500 text-xs font-medium text-emerald-400"
              >
                + Ajouter une carte
              </button>
            </div>

            <button
              type="submit"
              disabled={busy || aiBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publier le paquet</span>
            </button>
          </form>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-white">Paquets publiés ({flashcardDecks.length})</h3>
            <BulkSelectionBar
              label="paquet"
              totalCount={flashcardDecks.length}
              selectedIds={selectedIdsByTab.flashcards}
              disabled={busy}
              onToggleAll={() => toggleSelectAllForTab('flashcards', flashcardDecks.map((d) => d.id))}
              onDeleteSelected={() => void handleBulkDelete('flashcards')}
            />
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {flashcardDecks.map((d) => {
                const checked = selectedIdsByTab.flashcards.includes(d.id);
                return (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between gap-3 border rounded-xl p-3 transition ${
                      checked
                        ? 'bg-red-950/20 border-red-800/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection('flashcards', d.id)}
                        disabled={busy}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{d.title}</p>
                        <p className="text-xs text-slate-400">
                          Séries {(d as FlashcardDeck & { series?: string[] }).series?.join(', ') || d.serie} • {d.subject} • {d.cards?.length || 0} cartes
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteDeck(d.id)}
                      disabled={busy}
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-900 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ÉLÈVES */}
      {activeTab === 'users' && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-white">Élèves inscrits ({profiles.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 px-3">Nom</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Téléphone</th>
                  <th className="py-2.5 px-3">Série</th>
                  <th className="py-2.5 px-3">Rôle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {profiles.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-medium">
                      {p.first_name} {p.last_name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{p.email}</td>
                    <td className="py-2.5 px-3 text-slate-400">{p.phone || '—'}</td>
                    <td className="py-2.5 px-3">Série {p.serie}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs ${
                          p.role === 'admin'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {p.role}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
