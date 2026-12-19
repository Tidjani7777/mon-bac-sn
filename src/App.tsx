import { supabase } from "./supabase";

export interface ExtractCourseFromPdfParams {
  file: File;
  series: string;
  subject: string;
  chapter?: string;
  orderNum?: number;
  pdfText?: string;
  persist?: boolean;
}

export interface ExtractedCourseResult {
  titre: string;
  chapitre: string;
  resume_court: string;
  contenu_detaille: string;
  subject_content: string;
  correction_content: string;
  quiz: unknown[];
  flashcards: unknown[];
  provider: string;
  raw: Record<string, unknown>;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64.trim());
    };
    reader.onerror = () => {
      reject(new Error("Impossible de lire le fichier PDF."));
    };
    reader.readAsDataURL(file);
  });
}

function pickString(
  source: Record<string, unknown>,
  keys: string[],
  fallback = ""
): string {
  for (const key of keys) {
    const val = source[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

function pickArray(source: Record<string, unknown>, keys: string[]): unknown[] {
  for (const key of keys) {
    const val = source[key];
    if (Array.isArray(val)) return val;
  }
  return [];
}

export async function extractCourseFromPdf(
  params: ExtractCourseFromPdfParams
): Promise<ExtractedCourseResult> {
  const { file, series, subject, chapter, orderNum, pdfText, persist } = params;

  const pdfBase64 = await fileToBase64(file);
  const cleanFileNameTitle = file.name
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();

  const { data, error } = await supabase.functions.invoke("admin-ai", {
    body: {
      action: "extract_pdf_course",
      fileName: file.name,
      pdfBase64,
      pdfText: pdfText || "",
      series,
      subject,
      chapter: chapter || "",
      order_num: orderNum ?? 1,
      persist: Boolean(persist),
    },
  });

  if (error) {
    const msg = error.message || "Erreur lors de l'appel à admin-ai.";
    if (msg.includes("Failed to send a request to the Edge Function")) {
      throw new Error(
        "Failed to send a request to the Edge Function — vérifie CORS, le déploiement de admin-ai et le secret GEMINI_API_KEY sur Supabase."
      );
    }
    throw new Error(msg);
  }

  const root = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const payload =
    (root.course && typeof root.course === "object"
      ? (root.course as Record<string, unknown>)
      : null) ||
    (root.data && typeof root.data === "object"
      ? (root.data as Record<string, unknown>)
      : null) ||
    root;

  const titre = pickString(payload, ["title", "titre", "name"], cleanFileNameTitle);
  const chapitre = pickString(payload, ["chapter", "chapitre"], subject);
  const resume_court = pickString(payload, ["summary", "resume_court", "resume"], "");
  const contenu_detaille = pickString(
    payload,
    ["content", "contenu_detaille", "contenu", "markdown"],
    ""
  );
  const subject_content = pickString(
    payload,
    ["subject_content", "enonce", "subject_text"],
    ""
  );
  const correction_content = pickString(
    payload,
    ["correction_content", "correction", "corrige"],
    ""
  );

  const quiz = pickArray(payload, ["questions", "quiz"]);
  const flashcards = pickArray(payload, ["flashcards", "cards"]);
  const provider = pickString(root, ["provider"], "admin-ai");

  return {
    titre,
    chapitre,
    resume_court,
    contenu_detaille,
    subject_content,
    correction_content,
    quiz,
    flashcards,
    provider,
    raw: root,
  };
}
