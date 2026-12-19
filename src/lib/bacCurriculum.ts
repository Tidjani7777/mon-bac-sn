export type LiterarySeries = "L1A" | "L1B" | "L'1" | "L2";

export type ModernLanguage =
  | "Anglais"
  | "Allemand"
  | "Espagnol"
  | "Portugais"
  | "Arabe moderne"
  | "Italien"
  | "Russe";

export type ClassicalLanguage = "Latin" | "Arabe classique" | "Grec";

export type L2Option = "LV2" | "Économie générale";

export interface StudentTrackSelection {
  series: LiterarySeries;
  lv1: ModernLanguage;
  lv2?: ModernLanguage;
  classicalOption?: ClassicalLanguage;
  l2Option?: L2Option;
  includeGreekInL1A?: boolean;
}

export interface SubjectCourseSpace {
  id: string;
  label: string;
  kind: "core" | "language_written" | "language_oral" | "classical" | "economics";
  language?: ModernLanguage | ClassicalLanguage;
  sections: string[];
}

export const LITERARY_SERIES: LiterarySeries[] = ["L1A", "L1B", "L'1", "L2"];

export const MODERN_LANGUAGES: ModernLanguage[] = [
  "Anglais",
  "Allemand",
  "Espagnol",
  "Portugais",
  "Arabe moderne",
  "Italien",
  "Russe",
];

export const CLASSICAL_LANGUAGES: ClassicalLanguage[] = [
  "Latin",
  "Arabe classique",
  "Grec",
];

export const CORE_STUDENT_SECTIONS = [
  "Programme officiel",
  "Liste des chapitres",
  "Leçons complètes",
  "Résumés",
  "Exercices",
  "Sujets de devoirs",
  "Anciens sujets du BAC",
  "Corrections détaillées",
];

const LANGUAGE_SYLLABUS: Record<ModernLanguage, string[]> = {
  Anglais: [
    "Grammar",
    "Vocabulary",
    "Reading comprehension",
    "Writing",
    "Translation",
    "Text analysis",
  ],
  Espagnol: [
    "Grammaire espagnole",
    "Vocabulaire",
    "Compréhension écrite",
    "Expression écrite",
    "Conjugaison",
    "Traduction",
  ],
  Allemand: [
    "Grammatik",
    "Wortschatz",
    "Leseverstehen",
    "Schriftlicher Ausdruck",
    "Übersetzung",
    "Textanalyse",
  ],
  Portugais: [
    "Gramática",
    "Vocabulário",
    "Compreensão escrita",
    "Expressão escrita",
    "Conjugação",
    "Tradução",
  ],
  "Arabe moderne": [
    "Grammaire (Nahw / Sarf)",
    "Vocabulaire",
    "Compréhension écrite",
    "Expression écrite",
    "Traduction",
    "Analyse de texte",
  ],
  Italien: [
    "Grammatica",
    "Lessico",
    "Comprensione scritta",
    "Produzione scritta",
    "Traduzione",
    "Analisi del testo",
  ],
  Russe: [
    "Грамматика (Grammaire)",
    "Лексика (Vocabulaire)",
    "Чтение (Compréhension écrite)",
    "Письмо (Expression écrite)",
    "Перевод (Traduction)",
    "Анализ текста",
  ],
};

export function getAllowedLv2(
  series: LiterarySeries,
  lv1: ModernLanguage
): ModernLanguage[] {
  if (series === "L1A") return [];
  return MODERN_LANGUAGES.filter((lang) => lang !== lv1);
}

export function validateTrackSelection(
  sel: StudentTrackSelection
): { valid: boolean; error?: string } {
  if (sel.series === "L1A") {
    if (!sel.classicalOption || sel.classicalOption === "Grec") {
      return { valid: false, error: "Choisis Latin ou Arabe classique en L1A." };
    }
    return { valid: true };
  }

  if (sel.series === "L1B") {
    if (!sel.lv2 || sel.lv2 === sel.lv1) {
      return { valid: false, error: "En L1B, LV2 est obligatoire et doit différer de LV1." };
    }
    if (!sel.classicalOption || sel.classicalOption === "Grec") {
      return { valid: false, error: "Choisis Latin ou Arabe classique en L1B." };
    }
    return { valid: true };
  }

  if (sel.series === "L'1") {
    if (!sel.lv2 || sel.lv2 === sel.lv1) {
      return { valid: false, error: "En L'1, LV2 est obligatoire et doit différer de LV1." };
    }
    return { valid: true };
  }

  // L2 : option exclusive LV2 ou Économie générale
  if (sel.l2Option === "LV2") {
    if (!sel.lv2 || sel.lv2 === sel.lv1) {
      return { valid: false, error: "En L2 (option LV2), LV2 doit différer de LV1." };
    }
  }
  return { valid: true };
}

export function buildLiterarySubjects(
  sel: StudentTrackSelection
): SubjectCourseSpace[] {
  const baseCore = (id: string, label: string): SubjectCourseSpace => ({
    id,
    label,
    kind: "core",
    sections: CORE_STUDENT_SECTIONS,
  });

  const langSpace = (
    id: string,
    label: string,
    lang: ModernLanguage,
    kind: "language_written" | "language_oral"
  ): SubjectCourseSpace => ({
    id,
    label,
    kind,
    language: lang,
    sections: [...LANGUAGE_SYLLABUS[lang], ...CORE_STUDENT_SECTIONS],
  });

  const subjects: SubjectCourseSpace[] = [
    baseCore("fr", "Français"),
    baseCore("philo", "Philosophie"),
    baseCore("hg", "Histoire-Géographie"),
  ];

  if (sel.series === "L1A") {
    subjects.push(langSpace("lv1", sel.lv1, sel.lv1, "language_written"));
    subjects.push(baseCore("math", "Mathématiques"));
    if (sel.classicalOption) {
      subjects.push({
        id: "classical",
        label: sel.classicalOption,
        kind: "classical",
        language: sel.classicalOption,
        sections: CORE_STUDENT_SECTIONS,
      });
    }
    if (sel.includeGreekInL1A) {
      subjects.push({
        id: "greek",
        label: "Grec",
        kind: "classical",
        language: "Grec",
        sections: CORE_STUDENT_SECTIONS,
      });
    }
    return subjects;
  }

  if (sel.series === "L1B") {
    subjects.push(langSpace("lv1", sel.lv1, sel.lv1, "language_written"));
    if (sel.lv2 && sel.lv2 !== sel.lv1) {
      subjects.push(langSpace("lv2", sel.lv2, sel.lv2, "language_written"));
    }
    subjects.push(baseCore("math", "Mathématiques"));
    if (sel.classicalOption) {
      subjects.push({
        id: "classical",
        label: sel.classicalOption,
        kind: "classical",
        language: sel.classicalOption,
        sections: CORE_STUDENT_SECTIONS,
      });
    }
    return subjects;
  }

  if (sel.series === "L'1") {
    subjects.push(langSpace("lv1-ecrit", `${sel.lv1} écrit`, sel.lv1, "language_written"));
    subjects.push(langSpace("lv1-oral", `${sel.lv1} oral`, sel.lv1, "language_oral"));
    if (sel.lv2 && sel.lv2 !== sel.lv1) {
      subjects.push(langSpace("lv2-ecrit", `${sel.lv2} écrit`, sel.lv2, "language_written"));
    }
    subjects.push(baseCore("math", "Mathématiques"));
    return subjects;
  }

  // L2 : jamais LV2 et Économie générale ensemble
  subjects.push(langSpace("lv1", sel.lv1, sel.lv1, "language_written"));
  subjects.push(baseCore("math", "Mathématiques"));
  subjects.push(baseCore("svt-nat", "Sciences de la nature"));

  if (sel.l2Option === "Économie générale") {
    subjects.push({
      id: "eco",
      label: "Économie générale",
      kind: "economics",
      sections: CORE_STUDENT_SECTIONS,
    });
  } else if (sel.lv2 && sel.lv2 !== sel.lv1) {
    subjects.push(langSpace("lv2", sel.lv2, sel.lv2, "language_written"));
  }

  return subjects;
}
