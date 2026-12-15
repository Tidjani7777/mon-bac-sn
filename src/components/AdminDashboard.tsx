import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  Users,
  BookOpen,
  Headphones,
  FileCheck2,
  BrainCircuit,
  Layers
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  generateQuizWithAI,
  generateCourseWithAI,
  generateAnnaleCorrectionWithAI,
  generateFlashcardsWithAI
} from '../lib/groq';
import {
  ALL_SERIES,
  LV1_OPTIONS,
  LV2_OPTIONS,
  Serie,
  Course,
  AudioLesson,
  Annale,
  Quiz,
  Flashcard,
  UserProfile
} from '../types';

interface AdminDashboardProps {
  courses: Course[];
  audios: AudioLesson[];
  annales: Annale[];
  quizzes: Quiz[];
  flashcards: Flashcard[];
  students: UserProfile[];
  onRefresh: () => void;
}

type AdminTab = 'courses' | 'audios' | 'annales' | 'quizzes' | 'flashcards' | 'students';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  courses,
  audios,
  annales,
  quizzes,
  flashcards,
  students,
  onRefresh
}) => {
  const [tab, setTab] = useState<AdminTab>('courses');
  const [selectedSeries, setSelectedSeries] = useState<Serie[]>(['S1', 'S2', 'L1', 'L2']);
  const [targetLanguage, setTargetLanguage] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Philosophie');
  const [extra1, setExtra1] = useState('');
  const [extra2, setExtra2] = useState('');
  const [content1, setContent1] = useState('');
  const [content2, setContent2] = useState('');

  const [aiTopic, setAiTopic] = useState('');
  const [generatingAI, setGeneratingAI] = useState(false);

  const allLanguages = Array.from(new Set([...LV1_OPTIONS, ...LV2_OPTIONS]));

  const toggleSerie = (s: Serie) => {
    setSelectedSeries((prev) =>
      prev.includes(s) ? prev.filter((item) => item !== s) : [...prev, s]
    );
  };

  const resetForm = () => {
    setTitle('');
    setExtra1('');
    setExtra2('');
    setContent1('');
    setContent2('');
    setTargetLanguage('');
    setAiTopic('');
  };

  const handleAICourse = async () => {
    const topicToUse = aiTopic.trim() || title.trim();
    if (!topicToUse) {
      alert('Indique un thème ou un titre pour que l’IA rédige le cours.');
      return;
    }
    setGeneratingAI(true);
    try {
      const res = await generateCourseWithAI(
        subject,
        topicToUse,
        selectedSeries.join(', ') || 'Toutes séries'
      );
      setTitle(res.title || topicToUse);
      setExtra1(res.chapter || '');
      setExtra2(res.summary || '');
      setContent1(res.content || '');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur génération IA');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from('courses').insert({
      title,
      subject,
      chapter: extra1,
      summary: extra2,
      content: content1,
      series: selectedSeries,
      target_language: targetLanguage || null
    });
    resetForm();
    setSaving(false);
    onRefresh();
  };

  const handleCreateAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from('audio_lessons').insert({
      title,
      subject,
      duration: extra1 || '05:00',
      audio_url: extra2,
      transcript: content1,
      series: selectedSeries,
      target_language: targetLanguage || null
    });
    resetForm();
    setSaving(false);
    onRefresh();
  };

  const handleAIAnnale = async () => {
    if (!content1.trim() && !aiTopic.trim() && !title.trim()) {
      alert('Colle un énoncé de sujet OU indique un thème pour générer un sujet + corrigé.');
      return;
    }
    setGeneratingAI(true);
    try {
      const res = await generateAnnaleCorrectionWithAI(
        subject,
        selectedSeries.join(', ') || 'Toutes séries',
        content1,
        aiTopic.trim() || title.trim()
      );
      if (!title.trim() && res.title) setTitle(res.title);
      if (!content1.trim() && res.subject_content) setContent1(res.subject_content);
      setContent2(res.correction_content || '');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur génération IA');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleCreateAnnale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from('annales').insert({
      title,
      subject,
      year: Number(extra1) || 2025,
      session: extra2 || '1er Groupe',
      subject_content: content1,
      correction_content: content2,
      series: selectedSeries,
      target_language: targetLanguage || null
    });
    resetForm();
    setSaving(false);
    onRefresh();
  };

  const handleAIFlashcardsBatch = async () => {
    const topicToUse = aiTopic.trim() || title.trim();
    if (!topicToUse) {
      alert('Indique un thème pour générer un paquet de flashcards avec l’IA.');
      return;
    }
    setGeneratingAI(true);
    try {
      const cards = await generateFlashcardsWithAI(
        subject,
        topicToUse,
        selectedSeries.join(', ') || 'Toutes séries'
      );
      const deckName = title.trim() || `Paquet : ${topicToUse}`;
      const rows = cards.map((c) => ({
        deck_title: deckName,
        subject,
        front: c.front,
        back: c.back,
        series: selectedSeries,
        target_language: targetLanguage || null
      }));
      await supabase.from('flashcards').insert(rows);
      resetForm();
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur génération IA');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleCreateFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from('flashcards').insert({
      deck_title: title,
      subject,
      front: content1,
      back: content2,
      series: selectedSeries,
      target_language: targetLanguage || null
    });
    resetForm();
    setSaving(false);
    onRefresh();
  };

  const handleGenerateAndSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiTopic.trim()) return;
    setGeneratingAI(true);
    try {
      const questions = await generateQuizWithAI(
        subject,
        aiTopic,
        selectedSeries.join(', ') || 'Toutes séries'
      );
      await supabase.from('quizzes').insert({
        title: title || `Quiz : ${aiTopic}`,
        subject,
        description: `Quiz généré sur ${aiTopic}`,
        series: selectedSeries,
        target_language: targetLanguage || null,
        questions
      });
      resetForm();
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur génération IA');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleDelete = async (table: string, id: string) => {
    if (!confirm('Supprimer cet élément définitivement ?')) return;
    await supabase.from(table).delete().eq('id', id);
    onRefresh();
  };

  const SeriesAndLangSelector = () => (
    <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1.5">
          Séries concernées :
        </label>
        <div className="flex flex-wrap gap-1.5">
          {ALL_SERIES.map((s) => {
            const active = selectedSeries.includes(s);
            return (
              <button
                type="button"
                key={s}
                onClick={() => toggleSerie(s)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          Filtre Langue (optionnel — uniquement si cours/quiz de langue LV1 ou LV2) :
        </label>
        <select
          value={targetLanguage}
          onChange={(e) => setTargetLanguage(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
        >
          <option value="">Toutes langues (Matière générale)</option>
          {allLanguages.map((l) => (
            <option key={l} value={l}>
              Uniquement élèves ayant choisi : {l}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Tableau de bord Administrateur</h2>
          <p className="text-xs text-slate-300 mt-1">
            Gère tes cours, audios, annales, quiz IA, flashcards et suis les élèves inscrits.
          </p>
        </div>
        <div className="flex gap-3 text-center">
          <div className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700">
            <div className="text-lg font-bold text-emerald-400">{students.length}</div>
            <div className="text-[11px] text-slate-400">Élèves</div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700">
            <div className="text-lg font-bold text-amber-400">
              {courses.length + audios.length + annales.length + quizzes.length + flashcards.length}
            </div>
            <div className="text-[11px] text-slate-400">Ressources</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'courses', label: 'Cours (IA)', icon: BookOpen },
          { id: 'audios', label: 'Mon Bac Audio', icon: Headphones },
          { id: 'annales', label: 'Annales (IA)', icon: FileCheck2 },
          { id: 'quizzes', label: 'Quiz (IA)', icon: BrainCircuit },
          { id: 'flashcards', label: 'Flashcards (IA)', icon: Layers },
          { id: 'students', label: 'Élèves inscrits', icon: Users }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id as AdminTab);
                resetForm();
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'courses' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateCourse} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" /> Ajouter une fiche de cours
            </h3>

            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" /> Assistant IA : Rédiger la fiche automatiquement
              </div>
              <div className="flex gap-2">
                <input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Thème du cours (ex: La conscience et l'inconscient)"
                  className="flex-1 px-3 py-2 rounded-lg border border-emerald-300 text-xs bg-white"
                />
                <button
                  type="button"
                  disabled={generatingAI}
                  onClick={handleAICourse}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  {generatingAI ? 'Rédaction...' : 'Générer IA'}
                </button>
              </div>
            </div>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre du cours"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matière (ex: SVT, Maths, Philo)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                value={extra1}
                onChange={(e) => setExtra1(e.target.value)}
                placeholder="Chapitre (ex: Chapitre 2)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <input
              value={extra2}
              onChange={(e) => setExtra2(e.target.value)}
              placeholder="Résumé court"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={6}
              value={content1}
              onChange={(e) => setContent1(e.target.value)}
              placeholder="Contenu détaillé de la fiche de cours..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <SeriesAndLangSelector />
            <button
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
            >
              {saving ? 'Enregistrement...' : 'Publier le cours'}
            </button>
          </form>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-900">Cours publiés ({courses.length})</h3>
            <div className="space-y-2 max-h-[550px] overflow-y-auto">
              {courses.map((c) => (
                <div key={c.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{c.title}</div>
                    <div className="text-xs text-slate-500">
                      {c.subject} • Séries: {c.series.join(', ')} {c.target_language ? `• ${c.target_language}` : ''}
                    </div>
                  </div>
                  <button onClick={() => handleDelete('courses', c.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'audios' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateAudio} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900">Ajouter une capsule Mon Bac Audio</h3>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre de la capsule audio"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matière"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                value={extra1}
                onChange={(e) => setExtra1(e.target.value)}
                placeholder="Durée (ex: 04:30)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <input
              required
              type="url"
              value={extra2}
              onChange={(e) => setExtra2(e.target.value)}
              placeholder="URL du fichier MP3 / Audio"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              rows={4}
              value={content1}
              onChange={(e) => setContent1(e.target.value)}
              placeholder="Transcription ou notes clés de l'audio..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <SeriesAndLangSelector />
            <button disabled={saving} className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
              Publier l&apos;audio
            </button>
          </form>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-900">Audios publiés ({audios.length})</h3>
            {audios.map((a) => (
              <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{a.title}</div>
                  <div className="text-xs text-slate-500">{a.subject} • {a.duration}</div>
                </div>
                <button onClick={() => handleDelete('audio_lessons', a.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'annales' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateAnnale} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900">Ajouter une Annale & Corrigé</h3>

            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2.5">
              <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" /> Assistant IA : Générer le corrigé (ou sujet + corrigé)
              </div>
              <div className="flex gap-2">
                <input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Thème (si tu veux que l'IA crée aussi le sujet)"
                  className="flex-1 px-3 py-2 rounded-lg border border-amber-300 text-xs bg-white"
                />
                <button
                  type="button"
                  disabled={generatingAI}
                  onClick={handleAIAnnale}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  {generatingAI ? 'Génération...' : 'Corriger / Créer IA'}
                </button>
              </div>
            </div>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre (ex: Bac Sénégal Philosophie 2024)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matière"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                value={extra1}
                onChange={(e) => setExtra1(e.target.value)}
                placeholder="Année (2025)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                value={extra2}
                onChange={(e) => setExtra2(e.target.value)}
                placeholder="Session (1er Groupe)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <textarea
              required
              rows={4}
              value={content1}
              onChange={(e) => setContent1(e.target.value)}
              placeholder="Énoncé du sujet (colle le sujet ici puis clique sur Corriger / Créer IA)..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={5}
              value={content2}
              onChange={(e) => setContent2(e.target.value)}
              placeholder="Corrigé détaillé..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <SeriesAndLangSelector />
            <button disabled={saving} className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
              Publier l&apos;annale
            </button>
          </form>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-900">Annales publiées ({annales.length})</h3>
            {annales.map((an) => (
              <div key={an.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{an.title} ({an.year})</div>
                  <div className="text-xs text-slate-500">{an.subject} • {an.session}</div>
                </div>
                <button onClick={() => handleDelete('annales', an.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'quizzes' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleGenerateAndSaveQuiz} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" /> Générer un Quiz automatiquement avec l&apos;IA
            </h3>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre du quiz (optionnel)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Matière (ex: Histoire-Géo, SVT, Anglais)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="Thème précis (ex: La décolonisation en Afrique)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <SeriesAndLangSelector />
            <button
              disabled={generatingAI}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {generatingAI ? 'Génération des questions en cours...' : 'Générer et publier le Quiz IA'}
            </button>
          </form>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-900">Quiz publiés ({quizzes.length})</h3>
            {quizzes.map((q) => (
              <div key={q.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{q.title}</div>
                  <div className="text-xs text-slate-500">{q.subject} • {q.questions?.length || 0} questions</div>
                </div>
                <button onClick={() => handleDelete('quizzes', q.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'flashcards' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateFlashcard} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900">Ajouter des Flashcards</h3>

            <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200 space-y-2.5">
              <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-rose-600" /> Assistant IA : Générer et publier 6 flashcards d&apos;un coup
              </div>
              <div className="flex gap-2">
                <input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Thème (ex: Dates clés de la Guerre Froide)"
                  className="flex-1 px-3 py-2 rounded-lg border border-rose-300 text-xs bg-white"
                />
                <button
                  type="button"
                  disabled={generatingAI}
                  onClick={handleAIFlashcardsBatch}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  {generatingAI ? 'Création...' : 'Créer 6 cartes IA'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nom du paquet (ex: Définitions Philo)"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matière"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              value={content1}
              onChange={(e) => setContent1(e.target.value)}
              placeholder="Recto (Question / Notion / Formule)..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              required
              rows={3}
              value={content2}
              onChange={(e) => setContent2(e.target.value)}
              placeholder="Verso (Réponse / Explication)..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <SeriesAndLangSelector />
            <button disabled={saving} className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
              Ajouter cette carte manuellement
            </button>
          </form>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-bold text-slate-900">Flashcards ({flashcards.length})</h3>
            <div className="space-y-2 max-h-[550px] overflow-y-auto">
              {flashcards.map((f) => (
                <div key={f.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">{f.front}</div>
                    <div className="text-xs text-slate-500">{f.subject} • {f.deck_title}</div>
                  </div>
                  <button onClick={() => handleDelete('flashcards', f.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 overflow-x-auto">
          <h3 className="font-bold text-slate-900 mb-4">Liste des élèves inscrits ({students.length})</h3>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="py-2.5 px-3">Élève</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Série</th>
                <th className="py-2.5 px-3">Langues (LV1 / LV2)</th>
                <th className="py-2.5 px-3">Rôle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((st) => (
                <tr key={st.id}>
                  <td className="py-2.5 px-3 font-semibold">{st.first_name} {st.last_name}</td>
                  <td className="py-2.5 px-3 text-slate-600">{st.email}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-xs">
                      {st.serie}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">
                    {st.lv1 ? `${st.lv1} / ${st.lv2}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-semibold">
                    {st.role === 'admin' ? 'Admin' : 'Élève'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
