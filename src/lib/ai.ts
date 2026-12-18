import { supabase } from './supabase';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AskTaniaParams {
  messages: ChatMessage[];
  image?: string;
  matiere?: string;
}

export interface AskTaniaResult {
  text: string;
  remaining?: number;
}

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
      const base64 = String(reader.result || '').split(',')[1];
      if (!base64) {
        reject(new Error('Impossible de lire le fichier PDF.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du PDF.'));
    reader.readAsDataURL(file);
  });
}

export async function getRemainingTaniaQuota(): Promise<number | null> {
  try {
    const { data, error } = await supabase.functions.invoke('tania-api', {
      body: { action: 'quota' }
    });
    if (error || !data) return null;
    if (typeof data.remaining === 'number') return data.remaining;
    return null;
  } catch {
    return null;
  }
}

export async function askTaniaTutor(
  params: AskTaniaParams
): Promise<AskTaniaResult> {
  const { data, error } = await supabase.functions.invoke('tania-api', {
    body: {
      messages: params.messages,
      image: params.image,
      matiere: params.matiere
    }
  });

  if (error) {
    throw new Error(error.message || 'Erreur lors de la réponse de Tania.');
  }

  const text =
    typeof data?.text === 'string'
      ? data.text
      : typeof data?.reply === 'string'
        ? data.reply
        : '';

  if (!text) {
    throw new Error('Réponse vide de Tania IA.');
  }

  return {
    text,
    remaining: typeof data?.remaining === 'number' ? data.remaining : undefined
  };
}

export async function extractCourseFromPdf(params: {
  file: File;
  series: string;
  subject: string;
}): Promise<ExtractedCourseFromPdf> {
  if (params.file.type !== 'application/pdf') {
    throw new Error('Sélectionne un fichier PDF.');
  }

  if (params.file.size > 15 * 1024 * 1024) {
    throw new Error('PDF > 15 Mo : découpe-le par chapitre.');
  }

  const pdfBase64 = await fileToBase64(params.file);

  const { data, error } = await supabase.functions.invoke('admin-ai', {
    body: {
      action: 'extract_pdf_course',
      fileName: params.file.name,
      series: params.series,
      subject: params.subject,
      pdfBase64
    }
  });

  if (error) {
    throw new Error(error.message || "Erreur lors de l'appel à admin-ai.");
  }

  return {
    titre: String(data?.titre || params.file.name.replace(/\.pdf$/i, '')).trim(),
    chapitre: String(data?.chapitre || '').trim(),
    resume_court: String(data?.resume_court || '').trim(),
    contenu_detaille: String(data?.contenu_detaille || '').trim()
  };
}
