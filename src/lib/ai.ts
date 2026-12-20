import { supabase } from './supabase';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AskTaniaParams {
  messages: ChatMessage[];
  image?: string;
  matiere?: string;
  serie?: string;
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
  title?: string;
  chapter?: string;
  summary?: string;
  content?: string;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_INLINE_BASE64_BYTES = 4 * 1024 * 1024;

async function getBearerHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  let token = data.session?.access_token;

  if (!token) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    token = refreshed.session?.access_token;
  }

  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function extractInvokeErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (!error || typeof error !== 'object') return fallback;

  const errObj = error as {
    message?: string;
    context?: Response;
  };

  if (errObj.context && typeof errObj.context.json === 'function') {
    try {
      const payload = await errObj.context.clone().json();
      if (payload && typeof payload === 'object') {
        const msg =
          (payload as { error?: string; message?: string }).error ||
          (payload as { error?: string; message?: string }).message;
        if (msg) return String(msg);
      }
    } catch {
      try {
        const txt = await errObj.context.clone().text();
        if (txt && txt.trim().length < 260) return txt.trim();
      } catch {
        // ignore
      }
    }
  }

  return errObj.message || fallback;
}

async function extractTextFromPdfFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes);

  const chunks: string[] = [];
  const textMatches = raw.match(/\(([^()\\]{2,})\)/g) || [];
  for (const match of textMatches) {
    const cleaned = match
      .slice(1, -1)
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/[^\x20-\x7E\u00C0-\u024F\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length > 2) {
      chunks.push(cleaned);
    }
  }

  return chunks.join('\n').slice(0, 45000);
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

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

export async function getRemainingTaniaQuota(): Promise<number | null> {
  try {
    const headers = await getBearerHeaders();
    if (!headers.Authorization) return null;

    const { data, error } = await supabase.functions.invoke('tania-api', {
      headers,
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
  const headers = await getBearerHeaders();
  if (!headers.Authorization) {
    throw new Error('Session expirée : reconnecte-toi pour parler à Tania.');
  }

  const { data, error } = await supabase.functions.invoke('tania-api', {
    headers,
    body: {
      messages: params.messages,
      image: params.image,
      matiere: params.matiere,
      serie: params.serie
    }
  });

  if (error) {
    const detail = await extractInvokeErrorMessage(
      error,
      'Erreur lors de la réponse de Tania.'
    );
    throw new Error(detail);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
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

  if (params.file.size > MAX_PDF_BYTES) {
    throw new Error('PDF > 15 Mo : découpe-le par chapitre.');
  }

  const useInlinePdf = params.file.size <= MAX_INLINE_BASE64_BYTES;
  const pdfBase64 = useInlinePdf ? await fileToBase64(params.file) : undefined;
  const pdfText = useInlinePdf ? '' : await extractTextFromPdfFile(params.file);

  if (!pdfBase64 && !pdfText.trim()) {
    throw new Error(
      'PDF trop lourd (> 4 Mo) sans texte détecté. Découpe-le par chapitre.'
    );
  }

  const headers = await getBearerHeaders();
  const { data, error } = await supabase.functions.invoke('admin-ai', {
    headers,
    body: {
      action: 'extract_pdf_course',
      fileName: params.file.name,
      series: params.series,
      subject: params.subject,
      pdfText,
      pdfBase64
    }
  });

  if (error) {
    const detail = await extractInvokeErrorMessage(
      error,
      "Erreur lors de l'appel à admin-ai."
    );
    throw new Error(detail);
  }

  const root =
    data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const nested =
    root.course && typeof root.course === 'object'
      ? (root.course as Record<string, unknown>)
      : root.data && typeof root.data === 'object'
        ? (root.data as Record<string, unknown>)
        : root;

  const fallbackTitle = params.file.name.replace(/\.pdf$/i, '').trim();

  const titre =
    pickString(nested, ['titre', 'title']) ||
    pickString(root, ['titre', 'title']) ||
    fallbackTitle;
  const chapitre =
    pickString(nested, ['chapitre', 'chapter']) ||
    pickString(root, ['chapitre', 'chapter']);
  const resume_court =
    pickString(nested, ['resume_court', 'summary', 'resume']) ||
    pickString(root, ['resume_court', 'summary', 'resume']);
  const contenu_detaille =
    pickString(nested, ['contenu_detaille', 'content', 'contenu']) ||
    pickString(root, ['contenu_detaille', 'content', 'contenu']);

  return {
    titre,
    chapitre,
    resume_court,
    contenu_detaille,
    title: titre,
    chapter: chapitre,
    summary: resume_court,
    content: contenu_detaille
  };
}
