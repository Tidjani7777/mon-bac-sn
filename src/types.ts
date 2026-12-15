export type Serie = 'S1' | 'S2' | 'S3' | 'L1' | 'L2' | "L'1" | 'G' | 'T';
export type LV1 = 'Anglais' | 'Arabe';
export type LV2 = 'Espagnol' | 'Allemand' | 'Portugais' | 'Italien' | 'Arabe' | 'Russe';

export const ALL_SERIES: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];
export const LITERARY_SERIES: Serie[] = ['L1', 'L2', "L'1"];
export const LV1_OPTIONS: LV1[] = ['Anglais', 'Arabe'];
export const LV2_OPTIONS: LV2[] = ['Espagnol', 'Allemand', 'Portugais', 'Italien', 'Arabe', 'Russe'];

export interface UserProfile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'student' | 'admin';
  serie: Serie;
  lv1?: LV1 | null;
  lv2?: LV2 | null;
  created_at?: string;
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  chapter?: string;
  summary?: string;
  content: string;
  series: Serie[];
  target_language?: string | null;
  is_published: boolean;
  created_at?: string;
}

export interface AudioLesson {
  id: string;
  title: string;
  subject: string;
  duration?: string;
  audio_url: string;
  transcript?: string;
  series: Serie[];
  target_language?: string | null;
  is_published: boolean;
}

export interface Annale {
  id: string;
  title: string;
  subject: string;
  year: number;
  session: string;
  subject_content: string;
  correction_content: string;
  pdf_url?: string;
  series: Serie[];
  target_language?: string | null;
  is_published: boolean;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface Quiz {
  id: string;
  title: string;
  subject: string;
  description?: string;
  series: Serie[];
  target_language?: string | null;
  questions: QuizQuestion[];
  is_published: boolean;
}

export interface Flashcard {
  id: string;
  deck_title: string;
  subject: string;
  front: string;
  back: string;
  series: Serie[];
  target_language?: string | null;
  is_published: boolean;
}

export interface UserProgress {
  id?: string;
  user_id: string;
  item_type: 'course' | 'audio' | 'annale' | 'quiz' | 'flashcard';
  item_id: string;
  score?: number;
  completed: boolean;
}
