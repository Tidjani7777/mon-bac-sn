import React, { useEffect, useState } from "react";
import { extractCourseFromPdf } from "../lib/ai";
import { supabase } from "../lib/supabase";

const SERIES_LIST = ["S1", "S2", "S3", "L1", "L2", "L'1", "G", "T"];

const SUBJECTS_LIST = [
  "Mathématiques",
  "Physique-Chimie",
  "SVT",
  "Philosophie",
  "Français",
  "Histoire-Géographie",
  "Anglais",
  "Espagnol",
  "Portugais",
  "Arabe",
  "Économie",
  "Comptabilité",
  "Gestion",
  "Éducation civique / ECM",
  "Informatique",
];

export type AdminTab = "courses" | "quiz" | "annales" | "flashcards" | "audio";

interface AdminDashboardProps {
  initialTab?: AdminTab;
  courses?: unknown[];
  audios?: unknown[];
  annales?: unknown[];
  quizzes?: unknown[];
  flashcards?: unknown[];
  onRefresh?: () => void | Promise<void>;
}

interface GeneratedQuizItem {
  question: string;
  options: string[];
  answer: string;
  explanation?: string;
}

interface GeneratedFlashcardItem {
  front: string;
  back: string;
}

interface CourseRow {
  id: string;
  title?: string;
  chapter?: string;
  summary?: string;
  content?: string;
  subject?: string;
  series?: string[];
  order_num?: number;
}

interface QuizRow {
  id: string;
  title?: string;
  subject?: string;
  series?: string[];
  questions?: unknown;
}

interface AnnaleRow {
  id: string;
  title?: string;
  year?: number;
  subject?: string;
  series?: string[];
  content?: string;
  correction?: string;
}

interface DeckRow {
  id: string;
  title?: string;
  subject?: string;
  series?: string[];
}

interface AudioRow {
  id: string;
  title?: string;
  subject?: string;
  chapter?: string | null;
  chapter_order?: number | null;
  duration?: string | null;
  duration_seconds?: number | null;
  audio_url?: string | null;
  audio_path?: string | null;
  transcript?: string | null;
  series?: string[];
  is_published?: boolean;
}

function stripCodeFences(raw: string): string {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function tryParseObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(stripCodeFences(raw));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function readAudioDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const sec = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(sec);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

export function AdminDashboard(props: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(props.initialTab ?? "courses");

  useEffect(() => {
    if (props.initialTab) {
      setActiveTab(props.initialTab);
    }
  }, [props.initialTab]);

  // --- Bloc Cours ---
  const [selectedSeries, setSelectedSeries] = useState<string[]>(["S1"]);
  const [selectedSubject, setSelectedSubject] = useState("Mathématiques");
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [chapter, setChapter] = useState("");
  const [orderNum, setOrderNum] = useState(1);
  const [shortSummary, setShortSummary] = useState("");
  const [detailedContent, setDetailedContent] = useState("");

  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // --- Bloc Génération IA : Quiz ---
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState("");
  const [quizCount, setQuizCount] = useState(5);
  const [quizPreview, setQuizPreview] = useState("");
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isSavingQuiz, setIsSavingQuiz] = useState(false);

  // --- Bloc Génération IA : Annales ---
  const [editingAnnaleId, setEditingAnnaleId] = useState<string | null>(null);
  const [annaleTitle, setAnnaleTitle] = useState("");
  const [annaleYear, setAnnaleYear] = useState(new Date().getFullYear());
  const [annaleSubjectText, setAnnaleSubjectText] = useState("");
  const [annaleCorrection, setAnnaleCorrection] = useState("");
  const [isGeneratingAnnale, setIsGeneratingAnnale] = useState(false);
  const [isSavingAnnale, setIsSavingAnnale] = useState(false);

  // --- Bloc Génération IA : Flashcards ---
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [deckTitle, setDeckTitle] = useState("");
  const [cardsCount, setCardsCount] = useState(8);
  const [flashcardsPreview, setFlashcardsPreview] = useState("");
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [isSavingCards, setIsSavingCards] = useState(false);

  // --- Bloc Audio / Podcast (MP3 / WAV / M4A) ---
  const [editingAudioId, setEditingAudioId] = useState<string | null>(null);
  const [editingAudioPath, setEditingAudioPath] = useState<string | null>(null);
  const [editingAudioUrl, setEditingAudioUrl] = useState<string | null>(null);
  const [audioTitle, setAudioTitle] = useState("");
  const [audioChapter, setAudioChapter] = useState("");
  const [audioChapterOrder, setAudioChapterOrder] = useState(1);
  const [audioTranscript, setAudioTranscript] = useState("");
  const [audioFile, setAudioFile] = useState<File null |>(null);
  const [audioDurationSec, setAudioDurationSec] = useState(0);
  const [isSavingAudio, setIsSavingAudio] = useState(false);

  // --- Listes + sélection multiple ---
  const [coursesList, setCoursesList] = useState<CourseRow[]>([]);
  const [quizzesList, setQuizzesList] = useState<QuizRow[]>([]);
  const [annalesList, setAnnalesList] = useState<AnnaleRow[]>([]);
  const [decksList, setDecksList] = useState<DeckRow[]>([]);
  const [audiosList, setAudiosList] = useState<AudioRow[]>([]);

  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [selectedQuizIds, setSelectedQuizIds] = useState<string[]>([]);
  const [selectedAnnaleIds, setSelectedAnnaleIds] = useState<string[]>([]);
  const [selectedDeckIds, setSelectedDeckIds] = useState<string[]>([]);
  const [selectedAudioIds, setSelectedAudioIds] = useState<string[]>([]);
  const [isLoadingLists, setIsLoadingLists] = useState(false);

  async function loadAllContents() {
    setIsLoadingLists(true);
    try {
      const [cRes, qRes, aRes, dRes, auRes] = await Promise.all([
        supabase.from("courses").select("*").order("id", { ascending: false }),
        supabase.from("quizzes").select("*").order("id", { ascending: false }),
        supabase.from("annales").select("*").order("id", { ascending: false }),
        supabase.from("flashcard_decks").select("*").order("id", { ascending: false }),
        supabase.from("audio_lessons").select("*").order("created_at", { ascending: false }),
      ]);
      if (!cRes.error && Array.isArray(cRes.data)) setCoursesList(cRes.data as CourseRow[]);
      if (!qRes.error && Array.isArray(qRes.data)) setQuizzesList(qRes.data as QuizRow[]);
      if (!aRes.error && Array.isArray(aRes.data)) setAnnalesList(aRes.data as AnnaleRow[]);
      if (!dRes.error && Array.isArray(dRes.data)) setDecksList(dRes.data as DeckRow[]);
      if (!auRes.error && Array.isArray(auRes.data)) setAudiosList(auRes.data as AudioRow[]);
    } finally {
      setIsLoadingLists(false);
    }
  }

  useEffect(() => {
    void loadAllContents();
  }, []);

  function toggleSelection(id: string, current: string[], setter: (ids: string[]) => void) {
    setter(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }

  function toggleSelectAll(allIds: string[], current: string[], setter: (ids: string[]) => void) {
    setter(current.length === allIds.length ? [] : allIds);
  }

  function toggleSeries(serie: string) {
    setSelectedSeries((prev) => {
      if (prev.includes(serie)) {
        return prev.length > 1 ? prev.filter((s) => s !== serie) : prev;
      }
      return [...prev, serie];
    });
  }

  function selectAllSeries() {
    setSelectedSeries([...SERIES_LIST]);
  }

  async function invokeAdminAi(body: Record<string, unknown>) {
    const { data, error } = await supabase.functions.invoke("admin-ai", { body });
    if (error) {
      throw new Error(error.message || "Erreur lors de l'appel à admin-ai.");
    }
    return (data || {}) as Record<string, unknown>;
  }

  // --- Handlers Cours ---
  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setPdfError(null);
    setStatusMessage(null);
    setIsExtractingPdf(true);

    try {
      const extracted = await extractCourseFromPdf({
        file,
        series: selectedSeries.join(", "),
        subject: selectedSubject,
      });

      setTitle(extracted.titre);
      setChapter(extracted.chapitre);
      setShortSummary(extracted.resume_court);
      setDetailedContent(extracted.contenu_detaille);
      setStatusMessage("PDF extrait avec succès. Vérifie puis enregistre.");
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : "Échec de l'extraction du PDF.";
      setPdfError(
        rawMsg.includes("Failed to send a request to the Edge Function")
          ? "Failed to send a request to the Edge Function — vérifie CORS, le déploiement de admin-ai et le secret GEMINI_API_KEY sur Supabase."
          : rawMsg
      );
    } finally {
      setIsExtractingPdf(false);
      e.target.value = "";
    }
  }

  async function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);

    if (!title.trim() || !detailedContent.trim()) {
      setPdfError("Ajoute au moins un titre et le contenu du cours.");
      return;
    }

    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        chapter: chapter.trim(),
        summary: shortSummary.trim(),
        content: detailedContent.trim(),
        subject: selectedSubject,
        series: selectedSeries,
        order_num: Number(orderNum) || 1,
        published: true,
      };

      const query = editingCourseId
        ? supabase.from("courses").update(payload).eq("id", editingCourseId)
        : supabase.from("courses").insert(payload);

      const { error } = await query;

      if (error) {
        const msg = error.message || "";
        const missingColMatch = msg.match(/column "([^"]+)"/i);
        if (missingColMatch) {
          const fallbackPayload: Record<string, unknown> = {
            title: title.trim(),
            chapter: chapter.trim(),
            summary: shortSummary.trim(),
            content: detailedContent.trim(),
            subject: selectedSubject,
            series: selectedSeries,
          };
          const retry = editingCourseId
            ? await supabase.from("courses").update(fallbackPayload).eq("id", editingCourseId)
            : await supabase.from("courses").insert(fallbackPayload);
          if (retry.error) throw retry.error;
        } else {
          throw error;
        }
      }

      setEditingCourseId(null);
      setStatusMessage(
        `Cours enregistré dans courses pour les séries : ${selectedSeries.join(", ")}.`
      );
      await loadAllContents();
      await props.onRefresh?.();
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement."
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEditCourse(row: CourseRow) {
    setEditingCourseId(row.id);
    setTitle(row.title || "");
    setChapter(row.chapter || "");
    setOrderNum(Number(row.order_num) || 1);
    setShortSummary(row.summary || "");
    setDetailedContent(row.content || "");
    if (row.subject) setSelectedSubject(row.subject);
    if (Array.isArray(row.series) && row.series.length > 0) setSelectedSeries(row.series);
    setActiveTab("courses");
  }

  async function deleteCourses(ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase.from("courses").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }
    setSelectedCourseIds((prev) => prev.filter((id) => !ids.includes(id)));
    if (editingCourseId && ids.includes(editingCourseId)) setEditingCourseId(null);
    setStatusMessage(`${ids.length} cours supprimé(s).`);
    await loadAllContents();
    await props.onRefresh?.();
  }

  // --- Handler Quiz IA ---
  async function handleGenerateQuiz() {
    setPdfError(null);
    setStatusMessage(null);
    if (!quizTitle.trim()) {
      setPdfError("Saisis le titre du cours pour générer le quiz.");
      return;
    }
    setIsGeneratingQuiz(true);
    try {
      const data = await invokeAdminAi({
        action: "quiz",
        series: selectedSeries.join(", "),
        subject: selectedSubject,
        fileName: `${quizTitle.trim()}.txt`,
        prompt: `Génère un quiz QCM de ${quizCount} questions sur le cours "${quizTitle.trim()}" (Baccalauréat Sénégal). Réponds en JSON : {"title":"...","questions":[{"question":"","options":["A","B","C","D"],"answer":"","explanation":""}]}.`,
      });
      const rawText =
        typeof data.contenu_detaille === "string" && data.contenu_detaille.trim()
          ? data.contenu_detaille
          : JSON.stringify(data.raw ?? data, null, 2);
      setQuizPreview(rawText);
      setStatusMessage("Quiz généré par l'IA. Vérifie puis enregistre.");
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur génération quiz.");
    } finally {
      setIsGeneratingQuiz(false);
    }
  }

  async function handleSaveQuiz(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);
    if (!quizTitle.trim() || !quizPreview.trim()) {
      setPdfError("Génère ou renseigne le quiz avant d'enregistrer.");
      return;
    }
    setIsSavingQuiz(true);
    try {
      const parsed = tryParseObject(quizPreview);
      const questions: GeneratedQuizItem[] = Array.isArray(parsed?.questions)
        ? (parsed?.questions as GeneratedQuizItem[])
        : [];

      const payload = {
        title: String(parsed?.title || quizTitle.trim()),
        subject: selectedSubject,
        series: selectedSeries,
        questions: questions.length > 0 ? questions : quizPreview.trim(),
      };

      const { error } = editingQuizId
        ? await supabase.from("quizzes").update(payload).eq("id", editingQuizId)
        : await supabase.from("quizzes").insert(payload);
      if (error) throw error;

      setEditingQuizId(null);
      setStatusMessage("Quiz enregistré dans Supabase.");
      await loadAllContents();
      await props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde quiz.");
    } finally {
      setIsSavingQuiz(false);
    }
  }

  function startEditQuiz(row: QuizRow) {
    setEditingQuizId(row.id);
    setQuizTitle(row.title || "");
    if (row.subject) setSelectedSubject(row.subject);
    if (Array.isArray(row.series) && row.series.length > 0) setSelectedSeries(row.series);
    setQuizPreview(
      typeof row.questions === "string"
        ? row.questions
        : JSON.stringify({ title: row.title || "", questions: row.questions || [] }, null, 2)
    );
    setActiveTab("quiz");
  }

  async function deleteQuizzes(ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase.from("quizzes").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }
    setSelectedQuizIds((prev) => prev.filter((id) => !ids.includes(id)));
    if (editingQuizId && ids.includes(editingQuizId)) setEditingQuizId(null);
    setStatusMessage(`${ids.length} quiz supprimé(s).`);
    await loadAllContents();
    await props.onRefresh?.();
  }

  // --- Handler Annales IA ---
  async function handleGenerateAnnale() {
    setPdfError(null);
    setStatusMessage(null);
    if (!annaleTitle.trim()) {
      setPdfError("Saisis le titre ou thème de l'annale.");
      return;
    }
    setIsGeneratingAnnale(true);
    try {
      const data = await invokeAdminAi({
        action: "annale",
        series: selectedSeries.join(", "),
        subject: selectedSubject,
        fileName: `${annaleTitle.trim()}.txt`,
        prompt: `Génère un sujet type Bac Sénégal (${annaleYear}) et son corrigé détaillé sur "${annaleTitle.trim()}". Réponds en JSON : {"title":"...","year":${annaleYear},"subject_text":"...","correction":"..."}.`,
      });
      const parsed =
        tryParseObject(String(data.contenu_detaille || "")) ||
        (data.raw && typeof data.raw === "object"
          ? (data.raw as Record<string, unknown>)
          : null);

      setAnnaleSubjectText(
        String(parsed?.subject_text || parsed?.enonce || data.contenu_detaille || "").trim()
      );
      setAnnaleCorrection(
        String(parsed?.correction || parsed?.corrige || "").trim()
      );
      setStatusMessage("Annale générée par l'IA. Vérifie puis enregistre.");
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur génération annale.");
    } finally {
      setIsGeneratingAnnale(false);
    }
  }

  async function handleSaveAnnale(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);
    if (!annaleTitle.trim() || !annaleSubjectText.trim()) {
      setPdfError("Renseigne le titre et l'énoncé de l'annale.");
      return;
    }
    setIsSavingAnnale(true);
    try {
      const payload = {
        title: annaleTitle.trim(),
        year: Number(annaleYear) || new Date().getFullYear(),
        subject: selectedSubject,
        series: selectedSeries,
        content: annaleSubjectText.trim(),
        correction: annaleCorrection.trim(),
      };

      const { error } = editingAnnaleId
        ? await supabase.from("annales").update(payload).eq("id", editingAnnaleId)
        : await supabase.from("annales").insert(payload);
      if (error) throw error;

      setEditingAnnaleId(null);
      setStatusMessage("Annale enregistrée dans Supabase.");
      await loadAllContents();
      await props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde annale.");
    } finally {
      setIsSavingAnnale(false);
    }
  }

  function startEditAnnale(row: AnnaleRow) {
    setEditingAnnaleId(row.id);
    setAnnaleTitle(row.title || "");
    setAnnaleYear(Number(row.year) || new Date().getFullYear());
    setAnnaleSubjectText(row.content || "");
    setAnnaleCorrection(row.correction || "");
    if (row.subject) setSelectedSubject(row.subject);
    if (Array.isArray(row.series) && row.series.length > 0) setSelectedSeries(row.series);
    setActiveTab("annales");
  }

  async function deleteAnnales(ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase.from("annales").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }
    setSelectedAnnaleIds((prev) => prev.filter((id) => !ids.includes(id)));
    if (editingAnnaleId && ids.includes(editingAnnaleId)) setEditingAnnaleId(null);
    setStatusMessage(`${ids.length} annale(s) supprimée(s).`);
    await loadAllContents();
    await props.onRefresh?.();
  }

  // --- Handler Flashcards IA ---
  async function handleGenerateFlashcards() {
    setPdfError(null);
    setStatusMessage(null);
    if (!deckTitle.trim()) {
      setPdfError("Saisis le titre du cours pour générer les flashcards.");
      return;
    }
    setIsGeneratingCards(true);
    try {
      const data = await invokeAdminAi({
        action: "flashcards",
        series: selectedSeries.join(", "),
        subject: selectedSubject,
        fileName: `${deckTitle.trim()}.txt`,
        prompt: `Génère ${cardsCount} flashcards recto/verso sur "${deckTitle.trim()}" (Baccalauréat Sénégal). Réponds en JSON : {"title":"...","cards":[{"front":"","back":""}]}.`,
      });
      const rawText =
        typeof data.contenu_detaille === "string" && data.contenu_detaille.trim()
          ? data.contenu_detaille
          : JSON.stringify(data.raw ?? data, null, 2);
      setFlashcardsPreview(rawText);
      setStatusMessage("Flashcards générées par l'IA. Vérifie puis enregistre.");
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur génération flashcards.");
    } finally {
      setIsGeneratingCards(false);
    }
  }

  async function handleSaveFlashcards(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);
    if (!deckTitle.trim() || !flashcardsPreview.trim()) {
      setPdfError("Génère ou renseigne les flashcards avant d'enregistrer.");
      return;
    }
    setIsSavingCards(true);
    try {
      const parsed = tryParseObject(flashcardsPreview);
      const cards: GeneratedFlashcardItem[] = Array.isArray(parsed?.cards)
        ? (parsed?.cards as GeneratedFlashcardItem[])
        : [];

      let deckId = editingDeckId;
      if (deckId) {
        const { error: updErr } = await supabase
          .from("flashcard_decks")
          .update({
            title: String(parsed?.title || deckTitle.trim()),
            subject: selectedSubject,
            series: selectedSeries,
          })
          .eq("id", deckId);
        if (updErr) throw updErr;
        await supabase.from("flashcards").delete().eq("deck_id", deckId);
      } else {
        const { data: deck, error: deckError } = await supabase
          .from("flashcard_decks")
          .insert({
            title: String(parsed?.title || deckTitle.trim()),
            subject: selectedSubject,
            series: selectedSeries,
          })
          .select("id")
          .single();
        if (deckError) throw deckError;
        deckId = deck?.id || null;
      }

      if (deckId && cards.length > 0) {
        const rows = cards
          .filter((c) => c?.front && c?.back)
          .map((c, idx) => ({
            deck_id: deckId,
            deck_title: String(parsed?.title || deckTitle.trim()),
            subject: selectedSubject,
            series: selectedSeries,
            front: String(c.front).trim(),
            back: String(c.back).trim(),
            order_num: idx + 1,
          }));
        if (rows.length > 0) {
          const { error: cardsError } = await supabase.from("flashcards").insert(rows);
          if (cardsError) throw cardsError;
        }
      }

      setEditingDeckId(null);
      setStatusMessage("Deck de flashcards enregistré dans Supabase.");
      await loadAllContents();
      await props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde flashcards.");
    } finally {
      setIsSavingCards(false);
    }
  }

  async function startEditDeck(row: DeckRow) {
    setEditingDeckId(row.id);
    setDeckTitle(row.title || "");
    if (row.subject) setSelectedSubject(row.subject);
    if (Array.isArray(row.series) && row.series.length > 0) setSelectedSeries(row.series);
    const { data: cards } = await supabase
      .from("flashcards")
      .select("front,back")
      .eq("deck_id", row.id)
      .order("order_num", { ascending: true });
    setFlashcardsPreview(
      JSON.stringify({ title: row.title || "", cards: cards || [] }, null, 2)
    );
    setActiveTab("flashcards");
  }

  async function deleteDecks(ids: string[]) {
    if (ids.length === 0) return;
    await supabase.from("flashcards").delete().in("deck_id", ids);
    const { error } = await supabase.from("flashcard_decks").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }
    setSelectedDeckIds((prev) => prev.filter((id) => !ids.includes(id)));
    if (editingDeckId && ids.includes(editingDeckId)) setEditingDeckId(null);
    setStatusMessage(`${ids.length} deck(s) supprimé(s).`);
    await loadAllContents();
    await props.onRefresh?.();
  }

  // --- Handlers Audio / Podcast (Supabase Storage + audio_lessons) ---
  async function handleAudioFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setAudioFile(file);
    if (file) {
      if (!audioTitle.trim()) {
        setAudioTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
      }
      const sec = await readAudioDurationSeconds(file);
      setAudioDurationSec(sec);
    } else {
      setAudioDurationSec(0);
    }
  }

  function resetAudioForm() {
    setEditingAudioId(null);
    setEditingAudioPath(null);
    setEditingAudioUrl(null);
    setAudioTitle("");
    setAudioChapter("");
    setAudioChapterOrder(1);
    setAudioTranscript("");
    setAudioFile(null);
    setAudioDurationSec(0);
  }

  async function handleSaveAudio(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);

    if (!audioTitle.trim()) {
      setPdfError("Ajoute le titre du cours / podcast.");
      return;
    }
    if (!audioFile && !editingAudioUrl) {
      setPdfError("Sélectionne un fichier audio (MP3, WAV, M4A, OGG).");
      return;
    }

    setIsSavingAudio(true);
    try {
      let finalPath = editingAudioPath;
      let finalUrl = editingAudioUrl;

      if (audioFile) {
        const rawExt = audioFile.name.split(".").pop()?.toLowerCase() || "mp3";
        const ext = /^[a-z0-9]+$/.test(rawExt) ? rawExt : "mp3";
        const seriesSlug = (selectedSeries[0] || "S1").replace(/[^a-zA-Z0-9_-]/g, "");
        const filePath = `${seriesSlug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("audio-lessons")
          .upload(filePath, audioFile, {
            contentType: audioFile.type || "audio/mpeg",
            upsert: false,
          });

        if (uploadError) {
          throw new Error(
            `Upload Storage impossible (bucket "audio-lessons") : ${uploadError.message}`
          );
        }

        const { data: pubData } = supabase.storage
          .from("audio-lessons")
          .getPublicUrl(filePath);

        finalPath = filePath;
        finalUrl = pubData.publicUrl;
      }

      const durationSeconds = audioDurationSec > 0 ? audioDurationSec : 0;
      const durationLabel = durationSeconds > 0 ? formatDuration(durationSeconds) : null;

      const payload = {
        title: audioTitle.trim(),
        subject: selectedSubject,
        chapter: audioChapter.trim() || null,
        chapter_order: Number(audioChapterOrder) || 1,
        duration: durationLabel,
        duration_seconds: durationSeconds,
        audio_url: finalUrl,
        audio_path: finalPath,
        transcript: audioTranscript.trim() || null,
        series: selectedSeries,
        is_published: true,
      };

      const { error } = editingAudioId
        ? await supabase.from("audio_lessons").update(payload).eq("id", editingAudioId)
        : await supabase.from("audio_lessons").insert(payload);

      if (error) throw error;

      if (editingAudioId && audioFile && editingAudioPath && editingAudioPath !== finalPath) {
        await supabase.storage.from("audio-lessons").remove([editingAudioPath]);
      }

      resetAudioForm();
      setStatusMessage("Audio / podcast enregistré dans Mon Bac Audio.");
      await loadAllContents();
      await props.onRefresh?.();
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement audio."
      );
    } finally {
      setIsSavingAudio(false);
    }
  }

  function startEditAudio(row: AudioRow) {
    setEditingAudioId(row.id);
    setEditingAudioPath(row.audio_path || null);
    setEditingAudioUrl(row.audio_url || null);
    setAudioTitle(row.title || "");
    setAudioChapter(row.chapter || "");
    setAudioChapterOrder(Number(row.chapter_order) || 1);
    setAudioTranscript(row.transcript || "");
    setAudioDurationSec(Number(row.duration_seconds) || 0);
    setAudioFile(null);
    if (row.subject) setSelectedSubject(row.subject);
    if (Array.isArray(row.series) && row.series.length > 0) setSelectedSeries(row.series);
    setActiveTab("audio");
  }

  async function deleteAudios(ids: string[]) {
    if (ids.length === 0) return;
    const targets = audiosList.filter((a) => ids.includes(a.id));
    const paths = targets
      .map((a) => a.audio_path)
      .filter((p): p is string => Boolean(p));

    if (paths.length > 0) {
      await supabase.storage.from("audio-lessons").remove(paths);
    }

    const { error } = await supabase.from("audio_lessons").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }

    setSelectedAudioIds((prev) => prev.filter((id) => !ids.includes(id)));
    if (editingAudioId && ids.includes(editingAudioId)) resetAudioForm();
    setStatusMessage(`${ids.length} audio(s) supprimé(s).`);
    await loadAllContents();
    await props.onRefresh?.();
  }

  return (
    <div className="mx-auto max-w-4xl p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Administration MonBac (IA)</h1>
        <span className="text-xs text-slate-400">
          {coursesList.length} cours · {quizzesList.length} quiz · {annalesList.length} annales · {decksList.length} flashcards · {audiosList.length} audios
        </span>
      </div>

      {/* Sélecteur de module */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["courses", "Cours (PDF/Manuel)"],
            ["quiz", "Quiz (IA)"],
            ["annales", "Annales (IA)"],
            ["flashcards", "Flashcards (IA)"],
            ["audio", "Mon Bac Audio"],
          ] as [AdminTab, string][]
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setPdfError(null);
              setStatusMessage(null);
              setActiveTab(tab);
            }}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              activeTab === tab
                ? "bg-emerald-600 text-white"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Séries & matière communes */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">
            Séries concernées ({selectedSeries.length} sélectionnée(s))
          </span>
          <button
            type="button"
            onClick={selectAllSeries}
            className="text-xs font-semibold text-emerald-400 hover:underline"
          >
            Toutes les séries
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SERIES_LIST.map((serie) => {
            const active = selectedSeries.includes(serie);
            return (
              <button
                type="button"
                key={serie}
                onClick={() => toggleSeries(serie)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {serie}
              </button>
            );
          })}
        </div>

        <div className="pt-2 space-y-2">
          <span className="block text-sm font-medium">Matière concernée</span>
          <div className="flex flex-wrap gap-2">
            {SUBJECTS_LIST.map((subj) => (
              <button
                type="button"
                key={subj}
                onClick={() => setSelectedSubject(subj)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  selectedSubject === subj
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>
      </div>

      {pdfError && <p className="text-xs text-red-400">{pdfError}</p>}
      {statusMessage && <p className="text-xs text-emerald-400">{statusMessage}</p>}

      {/* ONGLET 1 : COURS */}
      {activeTab === "courses" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveCourse} className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
              <label className="block text-sm font-medium">
                Importer un PDF (copie complète du cours par IA)
              </label>
              <input
                type="file"
                accept="application/pdf"
                disabled={isExtractingPdf}
                onChange={handlePdfUpload}
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-2 file:text-white hover:file:bg-emerald-700"
              />
              {isExtractingPdf && (
                <p className="text-xs text-emerald-500">
                  Extraction du PDF en cours... cela peut prendre quelques secondes.
                </p>
              )}
            </div>

            <input
              type="text"
              placeholder="Titre de la leçon"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Chapitre"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="sm:col-span-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
              <input
                type="number"
                min={1}
                placeholder="Ordre"
                value={orderNum}
                onChange={(e) => setOrderNum(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Résumé court"
              value={shortSummary}
              onChange={(e) => setShortSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <textarea
              rows={12}
              placeholder="Contenu détaillé"
              value={detailedContent}
              onChange={(e) => setDetailedContent(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isSaving
                  ? "Enregistrement..."
                  : editingCourseId
                    ? "Mettre à jour le cours"
                    : "Enregistrer le cours"}
              </button>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourseId(null);
                    setTitle("");
                    setChapter("");
                    setShortSummary("");
                    setDetailedContent("");
                  }}
                  className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white"
                >
                  Annuler l'édition
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={coursesList.length > 0 && selectedCourseIds.length === coursesList.length}
                  onChange={() =>
                    toggleSelectAll(
                      coursesList.map((c) => c.id),
                      selectedCourseIds,
                      setSelectedCourseIds
                    )
                  }
                />
                Cours enregistrés ({coursesList.length})
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void loadAllContents()}
                  className="rounded bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                >
                  {isLoadingLists ? "Chargement..." : "Actualiser"}
                </button>
                {selectedCourseIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void deleteCourses(selectedCourseIds)}
                    className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Supprimer ({selectedCourseIds.length})
                  </button>
                )}
              </div>
            </div>
            <div className="divide-y divide-slate-800">
              {coursesList.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <label className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedCourseIds.includes(row.id)}
                      onChange={() =>
                        toggleSelection(row.id, selectedCourseIds, setSelectedCourseIds)
                      }
                    />
                    <span className="truncate font-medium">{row.title || "Sans titre"}</span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {row.subject || ""} {Array.isArray(row.series) ? `· ${row.series.join(", ")}` : ""}
                    </span>
                  </label>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEditCourse(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-emerald-300 hover:bg-slate-700"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCourses([row.id])}
                      className="rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 2 : QUIZ IA */}
      {activeTab === "quiz" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveQuiz} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Titre du cours (ex: Transmission de l'influx nerveux)"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                className="sm:col-span-3 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
              <input
                type="number"
                min={3}
                max={15}
                value={quizCount}
                onChange={(e) => setQuizCount(Number(e.target.value) || 5)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
            </div>

            <button
              type="button"
              disabled={isGeneratingQuiz}
              onClick={() => void handleGenerateQuiz()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isGeneratingQuiz ? "Génération du quiz..." : "Générer le quiz avec l'IA"}
            </button>

            <textarea
              rows={12}
              placeholder="Aperçu JSON du quiz généré..."
              value={quizPreview}
              onChange={(e) => setQuizPreview(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white font-mono"
            />

            <button
              type="submit"
              disabled={isSavingQuiz}
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSavingQuiz
                ? "Enregistrement..."
                : editingQuizId
                  ? "Mettre à jour le quiz"
                  : "Enregistrer le quiz"}
            </button>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={quizzesList.length > 0 && selectedQuizIds.length === quizzesList.length}
                  onChange={() =>
                    toggleSelectAll(
                      quizzesList.map((q) => q.id),
                      selectedQuizIds,
                      setSelectedQuizIds
                    )
                  }
                />
                Quiz enregistrés ({quizzesList.length})
              </label>
              {selectedQuizIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void deleteQuizzes(selectedQuizIds)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Supprimer ({selectedQuizIds.length})
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-800">
              {quizzesList.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <label className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedQuizIds.includes(row.id)}
                      onChange={() =>
                        toggleSelection(row.id, selectedQuizIds, setSelectedQuizIds)
                      }
                    />
                    <span className="truncate font-medium">{row.title || "Sans titre"}</span>
                    <span className="shrink-0 text-xs text-slate-400">{row.subject || ""}</span>
                  </label>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEditQuiz(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-emerald-300 hover:bg-slate-700"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteQuizzes([row.id])}
                      className="rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 3 : ANNALES IA */}
      {activeTab === "annales" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveAnnale} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Titre / thème de l'annale"
                value={annaleTitle}
                onChange={(e) => setAnnaleTitle(e.target.value)}
                className="sm:col-span-3 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
              <input
                type="number"
                min={2000}
                max={2030}
                value={annaleYear}
                onChange={(e) => setAnnaleYear(Number(e.target.value) || 2026)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
            </div>

            <button
              type="button"
              disabled={isGeneratingAnnale}
              onClick={() => void handleGenerateAnnale()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isGeneratingAnnale ? "Génération de l'annale..." : "Générer l'annale avec l'IA"}
            </button>

            <textarea
              rows={8}
              placeholder="Énoncé du sujet"
              value={annaleSubjectText}
              onChange={(e) => setAnnaleSubjectText(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <textarea
              rows={8}
              placeholder="Corrigé détaillé"
              value={annaleCorrection}
              onChange={(e) => setAnnaleCorrection(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <button
              type="submit"
              disabled={isSavingAnnale}
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSavingAnnale
                ? "Enregistrement..."
                : editingAnnaleId
                  ? "Mettre à jour l'annale"
                  : "Enregistrer l'annale"}
            </button>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={annalesList.length > 0 && selectedAnnaleIds.length === annalesList.length}
                  onChange={() =>
                    toggleSelectAll(
                      annalesList.map((a) => a.id),
                      selectedAnnaleIds,
                      setSelectedAnnaleIds
                    )
                  }
                />
                Annales enregistrées ({annalesList.length})
              </label>
              {selectedAnnaleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void deleteAnnales(selectedAnnaleIds)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Supprimer ({selectedAnnaleIds.length})
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-800">
              {annalesList.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <label className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedAnnaleIds.includes(row.id)}
                      onChange={() =>
                        toggleSelection(row.id, selectedAnnaleIds, setSelectedAnnaleIds)
                      }
                    />
                    <span className="truncate font-medium">
                      {row.title || "Sans titre"} {row.year ? `(${row.year})` : ""}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{row.subject || ""}</span>
                  </label>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEditAnnale(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-emerald-300 hover:bg-slate-700"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAnnales([row.id])}
                      className="rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 4 : FLASHCARDS IA */}
      {activeTab === "flashcards" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveFlashcards} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Titre du cours pour les flashcards"
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                className="sm:col-span-3 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
              <input
                type="number"
                min={3}
                max={30}
                value={cardsCount}
                onChange={(e) => setCardsCount(Number(e.target.value) || 8)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />
            </div>

            <button
              type="button"
              disabled={isGeneratingCards}
              onClick={() => void handleGenerateFlashcards()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isGeneratingCards ? "Génération des cartes..." : "Générer les flashcards avec l'IA"}
            </button>

            <textarea
              rows={12}
              placeholder="Aperçu JSON des flashcards générées..."
              value={flashcardsPreview}
              onChange={(e) => setFlashcardsPreview(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white font-mono"
            />

            <button
              type="submit"
              disabled={isSavingCards}
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSavingCards
                ? "Enregistrement..."
                : editingDeckId
                  ? "Mettre à jour les flashcards"
                  : "Enregistrer les flashcards"}
            </button>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={decksList.length > 0 && selectedDeckIds.length === decksList.length}
                  onChange={() =>
                    toggleSelectAll(
                      decksList.map((d) => d.id),
                      selectedDeckIds,
                      setSelectedDeckIds
                    )
                  }
                />
                Decks de flashcards enregistrés ({decksList.length})
              </label>
              {selectedDeckIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void deleteDecks(selectedDeckIds)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Supprimer ({selectedDeckIds.length})
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-800">
              {decksList.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <label className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedDeckIds.includes(row.id)}
                      onChange={() =>
                        toggleSelection(row.id, selectedDeckIds, setSelectedDeckIds)
                      }
                    />
                    <span className="truncate font-medium">{row.title || "Sans titre"}</span>
                    <span className="shrink-0 text-xs text-slate-400">{row.subject || ""}</span>
                  </label>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void startEditDeck(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-emerald-300 hover:bg-slate-700"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDecks([row.id])}
                      className="rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 5 : MON BAC AUDIO / PODCAST */}
      {activeTab === "audio" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveAudio} className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
              <label className="block text-sm font-semibold">
                Titre du cours / podcast
              </label>
              <input
                type="text"
                placeholder="Ex: Podcast Révision — La transmission synaptique"
                value={audioTitle}
                onChange={(e) => setAudioTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
              />

              <label className="block text-sm font-semibold pt-1">
                Ajouter le fichier audio (MP3, WAV, M4A, OGG — podcast recommandé en MP3 64 kbps)
              </label>
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                disabled={isSavingAudio}
                onChange={(e) => void handleAudioFileChange(e)}
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-2 file:text-white hover:file:bg-emerald-700"
              />

              {audioFile && (
                <p className="text-xs text-slate-300">
                  Fichier : {audioFile.name} ({(audioFile.size / (1024 * 1024)).toFixed(2)} Mo)
                  {audioDurationSec > 0 ? ` · Durée : ${formatDuration(audioDurationSec)}` : ""}
                </p>
              )}
              {!audioFile && audioDurationSec > 0 && (
                <p className="text-xs text-emerald-400">
                  Durée : {formatDuration(audioDurationSec)}
                </p>
              )}
              {editingAudioUrl && !audioFile && (
                <audio controls src={editingAudioUrl} className="mt-2 w-full" />
              )}
            </div>

            <details className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <summary className="cursor-pointer text-sm font-medium text-slate-300">
                Options avancées (chapitre, ordre, transcription)
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Chapitre (optionnel)"
                    value={audioChapter}
                    onChange={(e) => setAudioChapter(e.target.value)}
                    className="sm:col-span-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Ordre"
                    value={audioChapterOrder}
                    onChange={(e) => setAudioChapterOrder(Number(e.target.value) || 1)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
                  />
                </div>
                <textarea
                  rows={4}
                  placeholder="Résumé ou transcription du podcast (optionnel)"
                  value={audioTranscript}
                  onChange={(e) => setAudioTranscript(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
                />
              </div>
            </details>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={isSavingAudio}
                className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isSavingAudio
                  ? "Envoi en cours..."
                  : editingAudioId
                    ? "Mettre à jour l'audio"
                    : "Enregistrer l'audio"}
              </button>
              {editingAudioId && (
                <button
                  type="button"
                  onClick={resetAudioForm}
                  className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white"
                >
                  Annuler l'édition
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={audiosList.length > 0 && selectedAudioIds.length === audiosList.length}
                  onChange={() =>
                    toggleSelectAll(
                      audiosList.map((a) => a.id),
                      selectedAudioIds,
                      setSelectedAudioIds
                    )
                  }
                />
                Audios enregistrés ({audiosList.length})
              </label>
              {selectedAudioIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void deleteAudios(selectedAudioIds)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Supprimer ({selectedAudioIds.length})
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-800">
              {audiosList.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="space-y-1 min-w-0">
                    <label className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedAudioIds.includes(row.id)}
                        onChange={() =>
                          toggleSelection(row.id, selectedAudioIds, setSelectedAudioIds)
                        }
                      />
                      <span className="truncate font-medium">{row.title || "Sans titre"}</span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {row.subject || ""} {row.duration ? `· ${row.duration}` : ""}
                      </span>
                    </label>
                    {row.audio_url && (
                      <audio controls src={row.audio_url} className="h-8 max-w-xs" />
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEditAudio(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-emerald-300 hover:bg-slate-700"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAudios([row.id])}
                      className="rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
