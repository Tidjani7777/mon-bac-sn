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

const SUBJECT_SUB_OPTIONS: Record<string, string[]> = {
  "Histoire-Géographie": ["Histoire", "Géographie"],
  "Mathématiques": ["Algèbre", "Géométrie"],
};

type AdminTab = "courses" | "quiz" | "annales" | "flashcards" | "audio";
type AudioKind = "music" | "podcast";

interface AdminDashboardProps {
  courses?: unknown[];
  audios?: unknown[];
  annales?: unknown[];
  quizzes?: unknown[];
  flashcards?: unknown[];
  onRefresh?: () => void;
  [key: string]: unknown;
}

interface GeneratedQuizItem {
  question: string;
  options: string[];
  correctIndex?: number;
  answer?: string;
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
  subject_content?: string;
  correction_content?: string;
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
  kind?: AudioKind;
  category?: string;
  audio_url?: string;
  subject?: string;
  series?: string[];
  duration_sec?: number | null;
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

function pickNonEmptyString(...values: unknown[]): string {
  for (const v of values) {
    if (typeof v === "string" && v.trim().length > 0) {
      return v.trim();
    }
  }
  return "";
}

function inferParentAndSubSubject(rawSubject?: string): {
  parentSubject: string;
  subSubject: string;
} {
  const s = (rawSubject || "").trim();
  const norm = s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (norm === "histoire" || norm === "geographie" || norm.includes("histoire-geographie")) {
    return {
      parentSubject: "Histoire-Géographie",
      subSubject: norm === "geographie" ? "Géographie" : "Histoire",
    };
  }

  if (norm === "algebre" || norm === "geometrie" || norm.includes("mathematiques")) {
    return {
      parentSubject: "Mathématiques",
      subSubject: norm === "geometrie" ? "Géométrie" : "Algèbre",
    };
  }

  return {
    parentSubject: SUBJECTS_LIST.includes(s) ? s : "Mathématiques",
    subSubject: "",
  };
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Math.round(el.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    el.src = url;
  });
}

export function AdminDashboard(props: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("courses");

  // --- Bloc Cours ---
  const [selectedSeries, setSelectedSeries] = useState<string[]>(["S1"]);
  const [selectedSubject, setSelectedSubject] = useState("Mathématiques");
  const [selectedSubSubject, setSelectedSubSubject] = useState<string>("Algèbre");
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

  // --- Bloc Audio : Musique & Podcast ---
  const [audioKind, setAudioKind] = useState<AudioKind>("podcast");
  const [audioTitle, setAudioTitle] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);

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

  const subOptions = SUBJECT_SUB_OPTIONS[selectedSubject] || [];
  const effectiveSubject =
    subOptions.length > 0 && selectedSubSubject ? selectedSubSubject : selectedSubject;

  function handleSelectSubject(subj: string) {
    setSelectedSubject(subj);
    const nextSubs = SUBJECT_SUB_OPTIONS[subj];
    setSelectedSubSubject(nextSubs && nextSubs.length > 0 ? nextSubs[0] : "");
  }

  async function loadAllContents() {
    setIsLoadingLists(true);
    try {
      const [cRes, qRes, aRes, dRes, auRes] = await Promise.all([
        supabase.from("courses").select("*").order("created_at", { ascending: false }),
        supabase.from("quizzes").select("*").order("id", { ascending: false }),
        supabase.from("annales").select("*").order("id", { ascending: false }),
        supabase.from("flashcard_decks").select("*").order("id", { ascending: false }),
        supabase.from("audios").select("*").order("id", { ascending: false }),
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
    const root = (data || {}) as Record<string, unknown>;
    const nested =
      (root.course && typeof root.course === "object"
        ? (root.course as Record<string, unknown>)
        : null) ||
      (root.data && typeof root.data === "object"
        ? (root.data as Record<string, unknown>)
        : null) ||
      (root.result && typeof root.result === "object"
        ? (root.result as Record<string, unknown>)
        : null);
    return nested ? { ...nested, ...root } : root;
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
        subject: effectiveSubject,
      });

      const root = (extracted && typeof extracted === "object"
        ? extracted
        : {}) as Record<string, unknown>;

      const nested =
        (root.course && typeof root.course === "object"
          ? (root.course as Record<string, unknown>)
          : null) ||
        (root.data && typeof root.data === "object"
          ? (root.data as Record<string, unknown>)
          : null) ||
        (root.result && typeof root.result === "object"
          ? (root.result as Record<string, unknown>)
          : null) ||
        {};

      const raw =
        root.raw && typeof root.raw === "object"
          ? (root.raw as Record<string, unknown>)
          : nested.raw && typeof nested.raw === "object"
            ? (nested.raw as Record<string, unknown>)
            : {};

      const cleanFileName = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();

      const nextTitle = pickNonEmptyString(
        root.title,
        root.titre,
        nested.title,
        nested.titre,
        raw.title,
        raw.titre,
        cleanFileName
      );
      const nextChapter = pickNonEmptyString(
        root.chapter,
        root.chapitre,
        nested.chapter,
        nested.chapitre,
        raw.chapter,
        raw.chapitre
      );
      const nextSummary = pickNonEmptyString(
        root.summary,
        root.resume_court,
        root.resume,
        nested.summary,
        nested.resume_court,
        nested.resume,
        raw.summary,
        raw.resume_court,
        raw.resume
      );
      const nextContent = pickNonEmptyString(
        root.content,
        root.contenu_detaille,
        root.contenu,
        root.subject_content,
        nested.content,
        nested.contenu_detaille,
        nested.contenu,
        nested.subject_content,
        raw.content,
        raw.contenu_detaille,
        raw.contenu,
        raw.subject_content
      );

      setTitle(nextTitle);
      setChapter(nextChapter);
      setShortSummary(nextSummary);
      setDetailedContent(nextContent);

      if (!nextContent) {
        console.warn("Réponse PDF sans contenu exploitable :", extracted);
        setPdfError(
          "Extraction reçue mais le contenu détaillé est vide. Vérifie la console (F12)."
        );
        return;
      }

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
        chapter: chapter.trim() || null,
        summary: shortSummary.trim() || null,
        content: detailedContent.trim(),
        subject: effectiveSubject,
        series: selectedSeries,
        serie: selectedSeries[0] || null,
        order_num: Number(orderNum) || 1,
        published: true,
        is_published: true,
      };

      const query = editingCourseId
        ? supabase.from("courses").update(payload).eq("id", editingCourseId)
        : supabase.from("courses").insert(payload);

      const { error } = await query;

      if (error) {
        const msg = error.message || "";
        const isMissingCol = /column "[^"]+" of relation "courses" does not exist/i.test(msg);
        if (isMissingCol) {
          const fallbackPayload: Record<string, unknown> = {
            title: title.trim(),
            chapter: chapter.trim() || null,
            summary: shortSummary.trim() || null,
            content: detailedContent.trim(),
            subject: effectiveSubject,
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
        `Cours enregistré dans ${effectiveSubject} pour les séries : ${selectedSeries.join(", ")}.`
      );
      await loadAllContents();
      props.onRefresh?.();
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
    if (row.subject) {
      const inferred = inferParentAndSubSubject(row.subject);
      setSelectedSubject(inferred.parentSubject);
      setSelectedSubSubject(inferred.subSubject);
    }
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
    props.onRefresh?.();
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
        action: "generate_quiz",
        series: selectedSeries,
        subject: effectiveSubject,
        title: quizTitle.trim(),
        questions_count: quizCount,
        text: detailedContent.trim() || shortSummary.trim() || quizTitle.trim(),
      });

      const questions = Array.isArray(data.questions)
        ? data.questions
        : Array.isArray(data.quiz)
          ? data.quiz
          : [];

      const formatted = JSON.stringify(
        {
          title: pickNonEmptyString(data.title, `Quiz — ${quizTitle.trim()}`),
          questions,
        },
        null,
        2
      );
      setQuizPreview(formatted);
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
        subject: effectiveSubject,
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
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde quiz.");
    } finally {
      setIsSavingQuiz(false);
    }
  }

  function startEditQuiz(row: QuizRow) {
    setEditingQuizId(row.id);
    setQuizTitle(row.title || "");
    if (row.subject) {
      const inferred = inferParentAndSubSubject(row.subject);
      setSelectedSubject(inferred.parentSubject);
      setSelectedSubSubject(inferred.subSubject);
    }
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
    props.onRefresh?.();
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
        action: "generate_annale",
        series: selectedSeries,
        subject: effectiveSubject,
        title: annaleTitle.trim(),
        year: annaleYear,
        text: detailedContent.trim() || shortSummary.trim() || annaleTitle.trim(),
      });

      const subjectText = pickNonEmptyString(
        data.subject_content,
        data.enonce,
        data.content
      );
      const correctionText = pickNonEmptyString(
        data.correction_content,
        data.correction,
        data.corrige
      );

      setAnnaleSubjectText(subjectText);
      setAnnaleCorrection(correctionText);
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
        subject: effectiveSubject,
        series: selectedSeries,
        content: annaleSubjectText.trim(),
        correction: annaleCorrection.trim(),
        subject_content: annaleSubjectText.trim(),
        correction_content: annaleCorrection.trim(),
      };

      const { error } = editingAnnaleId
        ? await supabase.from("annales").update(payload).eq("id", editingAnnaleId)
        : await supabase.from("annales").insert(payload);
      if (error) throw error;

      setEditingAnnaleId(null);
      setStatusMessage("Annale enregistrée dans Supabase.");
      await loadAllContents();
      props.onRefresh?.();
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
    setAnnaleSubjectText(pickNonEmptyString(row.subject_content, row.content));
    setAnnaleCorrection(pickNonEmptyString(row.correction_content, row.correction));
    if (row.subject) {
      const inferred = inferParentAndSubSubject(row.subject);
      setSelectedSubject(inferred.parentSubject);
      setSelectedSubSubject(inferred.subSubject);
    }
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
    props.onRefresh?.();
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
        action: "generate_flashcards",
        series: selectedSeries,
        subject: effectiveSubject,
        title: deckTitle.trim(),
        cards_count: cardsCount,
        text: detailedContent.trim() || shortSummary.trim() || deckTitle.trim(),
      });

      const cards = Array.isArray(data.flashcards)
        ? data.flashcards
        : Array.isArray(data.cards)
          ? data.cards
          : [];

      const formatted = JSON.stringify(
        {
          title: pickNonEmptyString(data.title, `Flashcards — ${deckTitle.trim()}`),
          cards,
        },
        null,
        2
      );
      setFlashcardsPreview(formatted);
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
            subject: effectiveSubject,
            series: selectedSeries,
          })
          .eq("id", deckId);
        if (updErr) throw updErr;
      } else {
        const { data: deck, error: deckError } = await supabase
          .from("flashcard_decks")
          .insert({
            title: String(parsed?.title || deckTitle.trim()),
            subject: effectiveSubject,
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
            front: String(c.front).trim(),
            back: String(c.back).trim(),
            order_num: idx + 1,
          }));
        if (rows.length > 0) {
          const { data: insertedCards, error: cardsError } = await supabase
            .from("flashcards")
            .insert(rows)
            .select("id");
          if (cardsError) throw cardsError;
          if (editingDeckId && Array.isArray(insertedCards) && insertedCards.length > 0) {
            const keepIds = insertedCards.map((r) => r.id);
            await supabase
              .from("flashcards")
              .delete()
              .eq("deck_id", deckId)
              .not("id", "in", `(${keepIds.join(",")})`);
          }
        }
      }

      setEditingDeckId(null);
      setStatusMessage("Deck de flashcards enregistré dans Supabase.");
      await loadAllContents();
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde flashcards.");
    } finally {
      setIsSavingCards(false);
    }
  }

  async function startEditDeck(row: DeckRow) {
    setEditingDeckId(row.id);
    setDeckTitle(row.title || "");
    if (row.subject) {
      const inferred = inferParentAndSubSubject(row.subject);
      setSelectedSubject(inferred.parentSubject);
      setSelectedSubSubject(inferred.subSubject);
    }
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
    props.onRefresh?.();
  }

  // --- Handler Audio (Music / Podcast) ---
  async function handleAudioFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setAudioFile(file);
    if (file) {
      const dur = await readAudioDuration(file);
      setAudioDuration(dur);
    } else {
      setAudioDuration(0);
    }
  }

  async function handleSaveAudio(e: React.FormEvent) {
    e.preventDefault();
    setPdfError(null);
    setStatusMessage(null);

    if (!audioTitle.trim() || !audioFile) {
      setPdfError("Ajoute un titre et sélectionne un fichier audio.");
      return;
    }

    setIsUploadingAudio(true);
    try {
      const rawExt = audioFile.name.split(".").pop()?.toLowerCase() || "mp3";
      const safeExt = rawExt.replace(/[^a-z0-9]/g, "") || "mp3";
      const storagePath = `${audioKind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

      const { error: uploadError } = await supabase.storage
        .from("audios")
        .upload(storagePath, audioFile, {
          contentType: audioFile.type || "audio/mpeg",
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { data: pubData } = supabase.storage.from("audios").getPublicUrl(storagePath);
      const audioUrl = pubData.publicUrl;

      const fullPayload: Record<string, unknown> = {
        title: audioTitle.trim(),
        kind: audioKind,
        category: audioKind,
        audio_url: audioUrl,
        subject: effectiveSubject,
        series: selectedSeries,
        serie: selectedSeries[0] || null,
        duration_sec: audioDuration || null,
      };

      const { error: insertError } = await supabase.from("audios").insert(fullPayload);
      if (insertError) {
        const fallbackPayload: Record<string, unknown> = {
          title: audioTitle.trim(),
          kind: audioKind,
          audio_url: audioUrl,
          subject: effectiveSubject,
          series: selectedSeries,
        };
        const retry = await supabase.from("audios").insert(fallbackPayload);
        if (retry.error) throw retry.error;
      }

      setAudioTitle("");
      setAudioFile(null);
      setAudioDuration(0);
      setStatusMessage(
        `${audioKind === "podcast" ? "Podcast" : "Musique"} ajouté(e) à Mon Bac Audio.`
      );
      await loadAllContents();
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur lors de l'ajout audio.");
    } finally {
      setIsUploadingAudio(false);
    }
  }

  async function deleteAudios(ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase.from("audios").delete().in("id", ids);
    if (error) {
      setPdfError(error.message);
      return;
    }
    setSelectedAudioIds((prev) => prev.filter((id) => !ids.includes(id)));
    setStatusMessage(`${ids.length} audio(s) supprimé(s).`);
    await loadAllContents();
    props.onRefresh?.();
  }

  return (
    <div className="mx-auto max-w-4xl p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Administration MonBac (IA)</h1>
        <span className="text-xs text-slate-400">
          {coursesList.length} cours · {quizzesList.length} quiz · {annalesList.length} annales ·{" "}
          {decksList.length} flashcards · {audiosList.length} audios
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
            ["audio", "Audio (Musique / Podcast)"],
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
                onClick={() => handleSelectSubject(subj)}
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

          {subOptions.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <span className="block text-xs font-semibold text-emerald-400">
                Partie de {selectedSubject}
              </span>
              <div className="flex flex-wrap gap-2">
                {subOptions.map((sub) => (
                  <button
                    type="button"
                    key={sub}
                    onClick={() => setSelectedSubSubject(sub)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                      selectedSubSubject === sub
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                        : "bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>
          )}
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
                      {row.subject || ""}{" "}
                      {Array.isArray(row.series) ? `· ${row.series.join(", ")}` : ""}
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

      {/* ONGLET 5 : AUDIO (MUSIQUE / PODCAST) */}
      {activeTab === "audio" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAudio}
            className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
          >
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["podcast", "Podcast"],
                  ["music", "Musique"],
                ] as [AudioKind, string][]
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setAudioKind(kind)}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                    audioKind === kind
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder={
                audioKind === "podcast"
                  ? "Titre du podcast (ex: Résumé audio Philosophie — La conscience)"
                  : "Titre de la musique (ex: Ambiance révision Lofi)"
              }
              value={audioTitle}
              onChange={(e) => setAudioTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
            />

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
              <label className="block text-sm font-medium">
                Fichier audio ({audioKind === "podcast" ? "Podcast" : "Musique"})
              </label>
              <input
                type="file"
                accept="audio/*"
                disabled={isUploadingAudio}
                onChange={(e) => void handleAudioFileChange(e)}
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-2 file:text-white hover:file:bg-emerald-700"
              />
              {audioFile && (
                <p className="text-xs text-slate-300">
                  {audioFile.name} {audioDuration > 0 ? `· ${audioDuration}s` : ""}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isUploadingAudio}
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isUploadingAudio
                ? "Envoi en cours..."
                : `Publier dans ${audioKind === "podcast" ? "Podcast" : "Musique"}`}
            </button>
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
              {audiosList.map((row) => {
                const kindLabel = (row.kind || row.category) === "music" ? "Musique" : "Podcast";
                return (
                  <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <label className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedAudioIds.includes(row.id)}
                        onChange={() =>
                          toggleSelection(row.id, selectedAudioIds, setSelectedAudioIds)
                        }
                      />
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-emerald-300 shrink-0">
                        {kindLabel}
                      </span>
                      <span className="truncate font-medium">{row.title || "Sans titre"}</span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {row.subject || ""}{" "}
                        {Array.isArray(row.series) ? `· ${row.series.join(", ")}` : ""}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void deleteAudios([row.id])}
                      className="shrink-0 rounded bg-red-900/60 px-2.5 py-1 text-xs text-red-200 hover:bg-red-800"
                    >
                      Supprimer
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
