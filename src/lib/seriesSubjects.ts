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
    'Anglais'
  ],
  "L'1": [
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Mathématiques',
    'Anglais'
  ],
  L2: [
    'Français',
    'Philosophie',
    'Histoire-Géographie',
    'Mathématiques',
    'Anglais',
    'Économie générale',
    'Sciences de la Vie et de la Terre',
    'Sciences physiques'
  ],
  G: [
    'Économie générale',
    'Comptabilité',
    'Gestion',
    'Mathématiques',
    'Français',
    'Histoire-Géographie',
    'Anglais'
  ],
  T: [
    'Mathématiques',
    'Sciences physiques',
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

function isOfficialLanguage(subject: string): boolean {
  const norm = normalizeText(subject);
  return OFFICIAL_LANGUAGES.some((lang) => {
    const normLang = normalizeText(lang);
    return norm === normLang || norm.startsWith(`${normLang} `);
  });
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
  const isAdmin = student?.role === 'admin';
  const isL2 = selectedSeries === 'L2';
  const isLiterary = isL2 || selectedSeries === 'L1' || selectedSeries === "L'1";

  const fromDb = courses
    .filter((c) => matchesSeries(c.series, selectedSeries) && c.subject)
    .map((c) => String(c.subject).trim());

  // Visiteur non connecté : base officielle sans déverser toutes les langues
  if (!student) {
    const dbNonLang = fromDb.filter((s) => !isOfficialLanguage(s));
    return Array.from(new Set([...official, ...dbNonLang]));
  }

  // Admin : base officielle + toutes les matières de la BDD
  if (isAdmin) {
    return Array.from(new Set([...official, ...fromDb]));
  }

  // Séries non littéraires : base officielle + matières non-langues de la BDD
  if (!isLiterary) {
    const dbNonLang = fromDb.filter((s) => !isOfficialLanguage(s));
    return Array.from(new Set([...official, ...dbNonLang]));
  }

  const isL2Economy = isL2 && normalizeText(student.economy_track || '').includes('econom');

  const chosenLanguages = new Set<string>();
  if (student.lv1) chosenLanguages.add(normalizeText(student.lv1));
  if (!isL2Economy && student.lv2) chosenLanguages.add(normalizeText(student.lv2));
  if (student.classical_option) chosenLanguages.add(normalizeText(student.classical_option));
  if (!isL2Economy && student.l2_option) chosenLanguages.add(normalizeText(student.l2_option));
  if (student.include_greek_in_l1a) chosenLanguages.add('grec');

  const baseFiltered = official.filter((subj) => {
    const norm = normalizeText(subj);
    if (isL2 && norm.includes('econom')) return isL2Economy;
    if (!isOfficialLanguage(subj)) return true;
    if (chosenLanguages.size === 0) return norm === 'anglais';
    return chosenLanguages.has(norm);
  });

  const dbFiltered = fromDb.filter((subj) => {
    const norm = normalizeText(subj);
    if (isL2 && norm.includes('econom')) return isL2Economy;
    if (!isOfficialLanguage(subj)) return true;
    return chosenLanguages.has(norm);
  });

  const merged = Array.from(new Set([...baseFiltered, ...dbFiltered]));

  // Ajoute explicitement LV1 et LV2 choisies par l'élève
  for (const lang of chosenLanguages) {
    const formatted =
      OFFICIAL_LANGUAGES.find((l) => normalizeText(l) === lang) ||
      lang.charAt(0).toUpperCase() + lang.slice(1);
    if (!merged.some((m) => normalizeText(m) === lang)) {
      merged.push(formatted);
    }
  }

  return merged;
}
