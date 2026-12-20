export const OFFICIAL_LANGUAGES = [
  'Anglais',
  'Espagnol',
  'Allemand',
  'Arabe',
  'Portugais',
  'Italien',
  'Russe',
  'Latin',
  'Grec'
] as const;

export const SUBJECTS_BY_SERIES: Record<string, string[]> = {
  S1: [
    'Mathématiques',
    'Physique-Chimie',
    'SVT',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  S2: [
    'Mathématiques',
    'Physique-Chimie',
    'SVT',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  S3: [
    'Mathématiques',
    'Physique-Chimie',
    'SVT',
    'Sciences de l’Ingénieur',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  L1: [
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Mathématiques',
    'Anglais',
    'Espagnol',
    'Allemand',
    'Arabe',
    'Portugais',
    'Italien',
    'Russe',
    'Latin',
    'Grec'
  ],
  "L'1": [
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Mathématiques',
    'Anglais',
    'Espagnol',
    'Allemand',
    'Arabe',
    'Portugais',
    'Italien',
    'Russe'
  ],
  L2: [
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Mathématiques',
    'Économie',
    'SVT',
    'Physique-Chimie',
    'Anglais',
    'Espagnol',
    'Allemand',
    'Arabe',
    'Portugais',
    'Italien',
    'Russe'
  ],
  G: [
    'Économie',
    'Comptabilité',
    'Gestion',
    'Mathématiques',
    'Droit',
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Anglais'
  ],
  T: [
    'Mathématiques',
    'Physique-Chimie',
    'Technologie',
    'Philosophie',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ]
};

export interface SeriesFilterableItem {
  subject?: string | null;
  series?: string[] | null;
  published?: boolean | null;
}

export interface StudentTrackFilter {
  role?: string | null;
  lv1?: string | null;
  lv2?: string | null;
  economy_track?: string | null;
  classical_option?: string | null;
  l2_option?: string | null;
  include_greek_in_l1a?: boolean | null;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function matchesSeries(
  seriesList: string[] | null | undefined,
  selectedSeries: string
): boolean {
  if (!Array.isArray(seriesList) || seriesList.length === 0) return false;
  return seriesList.includes(selectedSeries);
}

export function getSubjectsForSeries(
  selectedSeries: string,
  courses: SeriesFilterableItem[] = [],
  student?: StudentTrackFilter | null
): string[] {
  const official = SUBJECTS_BY_SERIES[selectedSeries] || [];
  const fromDb = courses
    .filter((c) => matchesSeries(c.series, selectedSeries) && c.subject)
    .map((c) => String(c.subject).trim());

  const merged = Array.from(new Set([...official, ...fromDb]));

  if (!student || student.role === 'admin') {
    return merged;
  }

  const isL2 = selectedSeries === 'L2';
  const isLiterary = isL2 || selectedSeries === 'L1' || selectedSeries === "L'1";
  if (!isLiterary) {
    return merged;
  }

  const isL2Economy = isL2 && normalizeText(student.economy_track || '').includes('econom');
  const chosenLanguages = new Set<string>();

  if (student.lv1) chosenLanguages.add(normalizeText(student.lv1));
  if (!isL2Economy && student.lv2) chosenLanguages.add(normalizeText(student.lv2));
  if (student.classical_option) chosenLanguages.add(normalizeText(student.classical_option));
  if (!isL2Economy && student.l2_option) chosenLanguages.add(normalizeText(student.l2_option));
  if (student.include_greek_in_l1a) chosenLanguages.add('grec');

  return merged.filter((subject) => {
    const normSubj = normalizeText(subject);

    if (isL2 && normSubj.includes('econom')) {
      return isL2Economy;
    }

    const isLanguageSubject = OFFICIAL_LANGUAGES.some((lang) => {
      const normLang = normalizeText(lang);
      return normSubj === normLang || normSubj.startsWith(`${normLang} `);
    });

    if (!isLanguageSubject) {
      return true;
    }

    if (chosenLanguages.size === 0) {
      return normSubj === 'anglais';
    }

    return Array.from(chosenLanguages).some(
      (lang) => normSubj === lang || normSubj.includes(lang)
    );
  });
}
