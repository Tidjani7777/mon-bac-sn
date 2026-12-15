export type Serie = 'S1' | 'S2' | 'S3' | 'L1' | 'L2' | "L'1" | 'G' | 'T';

export type UserRole = 'student' | 'admin';

export type LV1 =
  | 'Anglais'
  | 'Espagnol'
  | 'Allemand'
  | 'Arabe'
  | 'Portugais'
  | 'Italien'
  | 'Russe';

export type LV2 =
  | 'Espagnol'
  | 'Allemand'
  | 'Arabe'
  | 'Portugais'
  | 'Italien'
  | 'Russe'
  | 'Anglais';

export const ALL_SERIES: Serie[] = ['S1', 'S2', 'S3', 'L1', 'L2', "L'1", 'G', 'T'];

export const LITERARY_SERIES: Serie[] = ['L1', 'L2', "L'1"];

export const LV1_OPTIONS: LV1[] = [
  'Anglais',
  'Espagnol',
  'Allemand',
  'Arabe',
  'Portugais',
  'Italien',
  'Russe'
];

export const LV2_OPTIONS: LV2[] = [
  'Espagnol',
  'Allemand',
  'Arabe',
  'Portugais',
  'Italien',
  'Russe',
  'Anglais'
];

export interface UserProfile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
  role: UserRole;
  serie: Serie;
  lv1?: string | null;
  lv2?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Course {
  id: string;
  title: string;
  chapter: string;
  chapter_order: number;
  subject: string;
  serie: Serie;
  summary: string;
  content: string;
  created_at?: string;
}

export interface AudioLesson {
  id: string;
  title: string;
  subject: string;
  serie: Serie;
  duration: string;
  audio_path: string;
  created_at?: string;
}

export interface Annale {
  id: string;
  title: string;
  subject: string;
  serie: Serie;
  year: number;
  subject_content: string;
  correction_content: string;
  created_at?: string;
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
  serie: Serie;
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
  subject: string;
  serie: Serie;
  cards: Flashcard[];
  created_at?: string;
}
