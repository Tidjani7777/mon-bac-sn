export type Serie = 'S1' | 'S2' | 'S3' | 'L1' | 'L2' | "L'1" | 'G' | 'T';

export type UserRole = 'student' | 'admin';

export type LV1 =
  | 'Anglais'
  | 'Espagnol'
  | 'Allemand'
  | 'Arabe'
  | 'Italien'
  | 'Portugais'
  | 'Russe';

export type LV2 =
  | 'Espagnol'
  | 'Allemand'
  | 'Arabe'
  | 'Italien'
  | 'Portugais'
  | 'Russe'
  | 'Anglais'
  | 'Aucune';

export type LV1Option = LV1;
export type LV2Option = LV2;

export const ALL_SERIES: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

export const LITERARY_SERIES: Serie[] = ['L1', 'L2', "L'1"];

export const LV1_OPTIONS: LV1[] = [
  'Anglais',
  'Espagnol',
  'Allemand',
  'Arabe',
  'Italien',
  'Portugais',
  'Russe'
];

export const LV2_OPTIONS: LV2[] = [
  'Espagnol',
  'Allemand',
  'Arabe',
  'Italien',
  'Portugais',
  'Russe',
  'Anglais',
  'Aucune'
];

export interface UserProfile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
  serie: Serie;
  lv1?: LV1 | string | null;
  lv2?: LV2 | string | null;
  role: UserRole;
  created_at?: string;
  updated_at?: string;
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  subjects?: string[];
  chapter: string;
  chapter_order?: number | null;
  serie: Serie;
  series?: Serie[];
  summary?: string | null;
  content: string;
  created_at?: string;
}

export interface AudioLesson {
  id: string;
  title: string;
  subject: string;
  subjects?: string[];
  chapter?: string | null;
  chapter_order?: number | null;
  serie: Serie;
  series?: Serie[];
  duration?: string | null;
  duration_seconds?: number | null;
  audio_url?: string | null;
  audio_path?: string | null;
  transcript?: string | null;
  cover_url?: string | null;
  created_at?: string;
}

export interface Annale {
  id: string;
  title: string;
  subject: string;
  subjects?: string[];
  serie: Serie;
  series?: Serie[];
  year: number;
  subject_content: string;
  correction_content: string;
  created_at?: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  correct_index?: number;
  explanation?: string;
}

export interface Quiz {
  id: string;
  title: string;
  subject: string;
  subjects?: string[];
  serie: Serie;
  series?: Serie[];
  questions: QuizQuestion[];
  created_at?: string;
}

export interface Flashcard {
  id?: string;
  front: string;
  back: string;
  subject?: string;
  deck_title?: string;
}

export type FlashcardItem = Flashcard;

export interface FlashcardDeck {
  id: string;
  title: string;
  deck_title?: string;
  subject: string;
  subjects?: string[];
  serie: Serie;
  series?: Serie[];
  cards: Flashcard[];
  created_at?: string;
}
