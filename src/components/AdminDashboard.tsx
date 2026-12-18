import React, { useState } from "react";
import { extractCourseFromPdf } from "../lib/ai";

// À placer dans ton composant AdminDashboard :
const [isExtractingPdf, setIsExtractingPdf] = useState(false);
const [pdfError, setPdfError] = useState<string | null>(null);

async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0];
  if (!file) return;

  setPdfError(null);
  setIsExtractingPdf(true);

  try {
    const extracted = await extractCourseFromPdf({
      file,
      series: selectedSeries,   // ex: "S1"
      subject: selectedSubject, // ex: "Mathématiques"
    });

    setTitle(extracted.titre);
    setChapter(extracted.chapitre);
    setShortSummary(extracted.resume_court);
    setDetailedContent(extracted.contenu_detaille);
  } catch (err) {
    setPdfError(
      err instanceof Error ? err.message : "Échec de l'extraction du PDF."
    );
  } finally {
    setIsExtractingPdf(false);
    e.target.value = "";
  }
}

// Dans ton JSX, juste au-dessus ou à côté de "Génération IA (optionnel)" :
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
    <p className="text-xs text-emerald-600">
      Extraction du PDF en cours... cela peut prendre quelques secondes.
    </p>
  )}
  {pdfError && <p className="text-xs text-red-500">{pdfError}</p>}
</div>
