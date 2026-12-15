import { supabase } from './supabase';
import type { QuizQuestion } from '../types';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

async function parseInvokeError(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (typeof body?.error === 'string' && body.error.trim()) {
          return body.error;
        }
      } catch {
        // Réponse non JSON
      }
    }
  }
  return error instanceof Error ? error.message : fallback;
}

export async function getRemainingTaniaQuota(): Promise<number | null> {
  const { data, error } = await supabase.rpc('mon_quota_tania');
  if (error || typeof data !== 'number') return null;
  return data;
}

export async function askTaniaTutor(params: {
  messages: ChatMessage[];
  image?: string;
  matiere?: string;
}): Promise<{ text: string; remaining?: number }> {
  const { data, error } = await supabase.functions.invoke('tania-api', {
    body: params
  });

  if (error) {
    throw new Error(await parseInvokeError(error, 'Impossible de contacter Tania.'));
  }
  if (data?.error) throw new Error(data.error);
  if (typeof data?.text !== 'string') throw new Error('Réponse invalide de Tania.');
  return { text: data.text, remaining: data.remaining };
}

export async function generateCourseWithAI(
  subject: string,
  topic: string,
  series: string
): Promise<{ title: string; chapter: string; summary: string; content: string }> {
  const { data, error } = await supabase.functions.invoke('admin-ai', {
    body: { action: 'course', subject, topic, series }
  });
  if (error) throw new Error(await parseInvokeError(error, 'Erreur génération cours.'));
  if (data?.error) throw new Error(data.error);
  return data.data;
}

export async function generateAnnaleCorrectionWithAI(
  subject: string,
  series: string,
  subjectContent?: string,
  topic?: string
): Promise<{ title: string; subject_content: string; correction_content: string }> {
  const { data, error } = await supabase.functions.invoke('admin-ai', {
    body: { action: 'annale', subject, series, subjectContent, topic }
  });
  if (error) throw new Error(await parseInvokeError(error, 'Erreur génération annale.'));
  if (data?.error) throw new Error(data.error);
  return data.data;
}

export async function generateFlashcardsWithAI(
  subject: string,
  topic: string,
  series: string
): Promise<{ front: string; back: string }[]> {
  const { data, error } = await supabase.functions.invoke('admin-ai', {
    body: { action: 'flashcards', subject, topic, series }
  });
  if (error) throw new Error(await parseInvokeError(error, 'Erreur génération flashcards.'));
  if (data?.error) throw new Error(data.error);
  return data.data.cards;
}

export async function generateQuizWithAI(
  subject: string,
  topic: string,
  series: string
): Promise<QuizQuestion[]> {
  const { data, error } = await supabase.functions.invoke('admin-ai', {
    body: { action: 'quiz', subject, topic, series }
  });
  if (error) throw new Error(await parseInvokeError(error, 'Erreur génération quiz.'));
  if (data?.error) throw new Error(data.error);
  return data.data.questions;
}
