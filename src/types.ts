export type Serie = 'S1' | 'S2' | 'S3' | 'L1' | 'L2' | "L'1" | 'G' | 'T';

export type UserRole = 'student' | 'admin';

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

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  serie: Serie;
  cards: FlashcardItem[];
  created_at?: string;
}
