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
];

export function AdminDashboard() {
  const [selectedSeries, setSelectedSeries] = useState("S1");
  const [selectedSubject, setSelectedSubject] = useState("Mathématiques");
  const [title, setTitle] = useState("");
  const [chapter, setChapter] = useState("");
  const [shortSummary, setShortSummary] = useState("");
  const [detailedContent, setDetailedContent] = useState("");

  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setPdfError(null);
    setStatusMessage(null);
    setIsExtractingPdf(true);

    try {
      const extracted = await extractCourseFromPdf({
        file,
        series: selectedSeries,
        subject: selectedSubject,
      });

      setTitle(extracted.titre);
      setChapter(extracted.chapitre);
      setShortSummary(extracted.resume_court);
      setDetailedContent(extracted.contenu_detaille);
      setStatusMessage("PDF extrait avec succès. Vérifie puis enregistre.");
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Échec de l'extraction du PDF."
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
      const { error } = await supabase.from("cours").insert({
        titre: title.trim(),
        chapitre: chapter.trim(),
        resume_court: shortSummary.trim(),
        contenu: detailedContent.trim(),
        matiere: selectedSubject,
        series: [selectedSeries],
        publiee: true,
      });

      if (error) throw error;
      setStatusMessage("Cours enregistré dans Supabase.");
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement."
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-4 space-y-5">
      <h1 className="text-xl font-bold">Ajouter un cours (Admin)</h1>

      <form onSubmit={handleSaveCourse} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SERIES_LIST.map((serie) => (
            <button
              type="button"
              key={serie}
              onClick={() => setSelectedSeries(serie)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                selectedSeries === serie
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200"
              }`}
            >
              {serie}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {SUBJECTS_LIST.map((subj) => (
            <button
              type="button"
              key={subj}
              onClick={() => setSelectedSubject(subj)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                selectedSubject === subj
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200"
              }`}
            >
              {subj}
            </button>
          ))}
        </div>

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
          {pdfError && <p className="text-xs text-red-500">{pdfError}</p>}
          {statusMessage && (
            <p className="text-xs text-emerald-500">{statusMessage}</p>
          )}
        </div>

        <input
          type="text"
          placeholder="Titre de la leçon"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
        />

        <input
          type="text"
          placeholder="Chapitre"
          value={chapter}
          onChange={(e) => setChapter(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white"
        />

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
    </div>
  );
}

export default AdminDashboard;
