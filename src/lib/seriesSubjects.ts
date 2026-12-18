export const SUBJECTS_BY_SERIES: Record<string, string[]> = {
  S1: [
    "Mathématiques",
    "Physique-Chimie",
    "SVT",
    "Philosophie",
    "Français",
    "Histoire-Géographie",
    "Anglais",
  ],
  S2: [
    "Mathématiques",
    "Physique-Chimie",
    "SVT",
    "Philosophie",
    "Français",
    "Histoire-Géographie",
    "Anglais",
  ],
  S3: [
    "Mathématiques",
    "Physique-Chimie",
    "SVT",
    "Philosophie",
    "Français",
    "Histoire-Géographie",
    "Anglais",
  ],
  L1: [
    "Français",
    "Philosophie",
    "Histoire-Géographie",
    "Anglais",
    "Espagnol",
    "Portugais",
    "Arabe",
  ],
  L2: [
    "Français",
    "Philosophie",
    "Histoire-Géographie",
    "Anglais",
    "Économie",
    "Espagnol",
    "Portugais",
  ],
  "L'1": [
    "Français",
    "Philosophie",
    "Histoire-Géographie",
    "Anglais",
    "Mathématiques",
  ],
  G: [
    "Économie",
    "Comptabilité",
    "Gestion",
    "Mathématiques",
    "Français",
    "Histoire-Géographie",
    "Anglais",
  ],
  T: [
    "Mathématiques",
    "Physique-Chimie",
    "Philosophie",
    "Français",
    "Histoire-Géographie",
    "Anglais",
  ],
};

export interface SeriesFilterableItem {
  subject?: string | null;
  series?: string[] | null;
  published?: boolean | null;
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
  courses: SeriesFilterableItem[] = []
): string[] {
  const official = SUBJECTS_BY_SERIES[selectedSeries] || [];
  const fromDb = courses
    .filter((c) => matchesSeries(c.series, selectedSeries) && c.subject)
    .map((c) => String(c.subject).trim());

  return Array.from(new Set([...official, ...fromDb]));
}
