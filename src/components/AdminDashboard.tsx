import React, { useState } from "react";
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

type AdminTab = "courses" | "quiz" | "annales" | "flashcards";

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
  answer: string;
  explanation?: string;
}

interface GeneratedFlashcardItem {
  front: string;
  back: string;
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

export function AdminDashboard(props: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("courses");

  // --- Bloc Cours (conservé tel quel) ---
  const [selectedSeries, setSelectedSeries] = useState<string[]>(["S1"]);
  const [selectedSubject, setSelectedSubject] = useState("Mathématiques");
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
  const [quizTitle, setQuizTitle] = useState("");
  const [quizCount, setQuizCount] = useState(5);
  const [quizPreview, setQuizPreview] = useState("");
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isSavingQuiz, setIsSavingQuiz] = useState(false);

  // --- Bloc Génération IA : Annales ---
  const [annaleTitle, setAnnaleTitle] = useState("");
  const [annaleYear, setAnnaleYear] = useState(new Date().getFullYear());
  const [annaleSubjectText, setAnnaleSubjectText] = useState("");
  const [annaleCorrection, setAnnaleCorrection] = useState("");
  const [isGeneratingAnnale, setIsGeneratingAnnale] = useState(false);
  const [isSavingAnnale, setIsSavingAnnale] = useState(false);

  // --- Bloc Génération IA : Flashcards ---
  const [deckTitle, setDeckTitle] = useState("");
  const [cardsCount, setCardsCount] = useState(8);
  const [flashcardsPreview, setFlashcardsPreview] = useState("");
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [isSavingCards, setIsSavingCards] = useState(false);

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

  // --- Handlers Cours (inchangés) ---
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

      const { error } = await supabase.from("courses").insert(payload);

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
          const retry = await supabase.from("courses").insert(fallbackPayload);
          if (retry.error) throw retry.error;
        } else {
          throw error;
        }
      }

      setStatusMessage(
        `Cours enregistré dans courses pour les séries : ${selectedSeries.join(", ")}.`
      );
      if (typeof props.onRefresh === "function") {
        props.onRefresh();
      }
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement."
      );
    } finally {
      setIsSaving(false);
    }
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

      const { error } = await supabase.from("quizzes").insert({
        title: String(parsed?.title || quizTitle.trim()),
        subject: selectedSubject,
        series: selectedSeries,
        questions: questions.length > 0 ? questions : quizPreview.trim(),
      });
      if (error) throw error;

      setStatusMessage("Quiz enregistré dans Supabase.");
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde quiz.");
    } finally {
      setIsSavingQuiz(false);
    }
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
      const { error } = await supabase.from("annales").insert({
        title: annaleTitle.trim(),
        year: Number(annaleYear) || new Date().getFullYear(),
        subject: selectedSubject,
        series: selectedSeries,
        content: annaleSubjectText.trim(),
        correction: annaleCorrection.trim(),
      });
      if (error) throw error;

      setStatusMessage("Annale enregistrée dans Supabase.");
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde annale.");
    } finally {
      setIsSavingAnnale(false);
    }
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

      if (deck?.id && cards.length > 0) {
        const rows = cards
          .filter((c) => c?.front && c?.back)
          .map((c, idx) => ({
            deck_id: deck.id,
            front: String(c.front).trim(),
            back: String(c.back).trim(),
            order_num: idx + 1,
          }));
        if (rows.length > 0) {
          const { error: cardsError } = await supabase.from("flashcards").insert(rows);
          if (cardsError) throw cardsError;
        }
      }

      setStatusMessage("Deck de flashcards enregistré dans Supabase.");
      props.onRefresh?.();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Erreur sauvegarde flashcards.");
    } finally {
      setIsSavingCards(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Administration MonBac (IA)</h1>
        <span className="text-xs text-slate-400">
          {Array.isArray(props.courses) ? `${props.courses.length} cours` : ""}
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

      {/* ONGLET 1 : COURS (inchangé) */}
      {activeTab === "courses" && (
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

          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {isSaving ? "Enregistrement..." : "Enregistrer le cours"}
          </button>
        </form>
      )}

      {/* ONGLET 2 : QUIZ IA */}
      {activeTab === "quiz" && (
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
            onClick={handleGenerateQuiz}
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
            {isSavingQuiz ? "Enregistrement..." : "Enregistrer le quiz"}
          </button>
        </form>
      )}

      {/* ONGLET 3 : ANNALES IA */}
      {activeTab === "annales" && (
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
            onClick={handleGenerateAnnale}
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
            {isSavingAnnale ? "Enregistrement..." : "Enregistrer l'annale"}
          </button>
        </form>
      )}

      {/* ONGLET 4 : FLASHCARDS IA */}
      {activeTab === "flashcards" && (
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
            onClick={handleGenerateFlashcards}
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
            {isSavingCards ? "Enregistrement..." : "Enregistrer les flashcards"}
          </button>
        </form>
      )}
    </div>
  );
}

export default AdminDashboard;
