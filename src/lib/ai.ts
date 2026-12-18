import { supabase } from "./supabase";

export interface ExtractedCourseFromPdf {
  titre: string;
  chapitre: string;
  resume_court: string;
  contenu_detaille: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result || "").split(",")[1];
      if (!base64) return reject(new Error("Lecture PDF impossible."));
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Erreur lecture PDF."));
    reader.readAsDataURL(file);
  });
}

export async function extractCourseFromPdf(params: {
  file: File;
  series: string;
  subject: string;
}): Promise<ExtractedCourseFromPdf> {
  if (params.file.type !== "application/pdf") {
    throw new Error("Sélectionne un fichier PDF.");
  }
  if (params.file.size > 15 * 1024 * 1024) {
    throw new Error("PDF > 15 Mo : découpe-le par chapitre.");
  }

  const pdfBase64 = await fileToBase64(params.file);

  const { data, error } = await supabase.functions.invoke("admin-ai", {
    body: {
      action: "extract_pdf_course",
      fileName: params.file.name,
      series: params.series,
      subject: params.subject,
      pdfBase64,
    },
  });

  if (error) {
    throw new Error(error.message || "Erreur lors de l'appel à admin-ai.");
  }

  return data as ExtractedCourseFromPdf;
}
