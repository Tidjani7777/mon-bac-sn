import React, { useMemo, useState } from "react";
import {
  buildLiterarySubjects,
  CLASSICAL_LANGUAGES,
  getAllowedLv2,
  LITERARY_SERIES,
  MODERN_LANGUAGES,
  validateTrackSelection,
  type ClassicalLanguage,
  type L2Option,
  type LiterarySeries,
  type ModernLanguage,
  type StudentTrackSelection,
} from "../lib/bacCurriculum";
import { supabase } from "../lib/supabase";

interface UserProfileLike {
  id?: string;
  series?: string;
  lv1?: ModernLanguage;
  lv2?: ModernLanguage;
  classical_option?: ClassicalLanguage;
  l2_option?: L2Option;
  include_greek_in_l1a?: boolean;
  track_locked?: boolean;
}

interface LiteraryTrackOnboardingProps {
  profile?: UserProfileLike | null;
  onCompleted?: (selection: StudentTrackSelection) => void;
}

const STORAGE_KEY = "monbac_literary_track_v1";

function normalizeSeries(raw?: string): LiterarySeries {
  if (raw === "L1A" || raw === "L1B" || raw === "L'1" || raw === "L2") {
    return raw;
  }
  return "L1B";
}

export function LiteraryTrackOnboarding({
  profile,
  onCompleted,
}: LiteraryTrackOnboardingProps) {
  const savedLocal = useMemo(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as { selection: StudentTrackSelection; locked: boolean }) : null;
    } catch {
      return null;
    }
  }, []);

  const isAlreadyLocked = Boolean(profile?.track_locked || savedLocal?.locked);

  const initialSelection: StudentTrackSelection = {
    series: normalizeSeries(profile?.series ?? savedLocal?.selection?.series),
    lv1: profile?.lv1 ?? savedLocal?.selection?.lv1 ?? "Anglais",
    lv2: profile?.lv2 ?? savedLocal?.selection?.lv2 ?? "Espagnol",
    classicalOption:
      profile?.classical_option ?? savedLocal?.selection?.classicalOption ?? "Latin",
    l2Option: profile?.l2_option ?? savedLocal?.selection?.l2Option ?? "Économie générale",
    includeGreekInL1A: Boolean(
      profile?.include_greek_in_l1a ?? savedLocal?.selection?.includeGreekInL1A
    ),
  };

  const [series, setSeries] = useState<LiterarySeries>(initialSelection.series);
  const [lv1, setLv1] = useState<ModernLanguage>(initialSelection.lv1);
  const [lv2, setLv2] = useState<ModernLanguage | undefined>(initialSelection.lv2);
  const [classicalOption, setClassicalOption] = useState<ClassicalLanguage | undefined>(
    initialSelection.classicalOption
  );
  const [l2Option, setL2Option] = useState<L2Option>(
    initialSelection.l2Option ?? "Économie générale"
  );
  const [includeGreekInL1A, setIncludeGreekInL1A] = useState<boolean>(
    Boolean(initialSelection.includeGreekInL1A)
  );
  const [lockedSelection, setLockedSelection] = useState<StudentTrackSelection | null>(
    isAlreadyLocked ? initialSelection : null
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const allowedLv2 = useMemo(() => getAllowedLv2(series, lv1), [series, lv1]);

  function handleSeriesChange(nextSeries: LiterarySeries) {
    setSeries(nextSeries);
    setErrorMsg(null);
    if (lv2 === lv1 || !getAllowedLv2(nextSeries, lv1).includes(lv2 as ModernLanguage)) {
      const firstAllowed = getAllowedLv2(nextSeries, lv1)[0];
      setLv2(firstAllowed);
    }
    if (classicalOption === "Grec") {
      setClassicalOption("Latin");
    }
  }

  function handleLv1Change(nextLv1: ModernLanguage) {
    setLv1(nextLv1);
    setErrorMsg(null);
    if (lv2 === nextLv1) {
      const nextLv2 = MODERN_LANGUAGES.find((l) => l !== nextLv1);
      setLv2(nextLv2);
    }
  }

  async function handleConfirmTrack(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const selection: StudentTrackSelection = {
      series,
      lv1,
      lv2: series === "L1A" || (series === "L2" && l2Option === "Économie générale") ? undefined : lv2,
      classicalOption: series === "L1A" || series === "L1B" ? classicalOption : undefined,
      l2Option: series === "L2" ? l2Option : undefined,
      includeGreekInL1A: series === "L1A" ? includeGreekInL1A : false,
    };

    const validation = validateTrackSelection(selection);
    if (!validation.valid) {
      setErrorMsg(validation.error || "Combinaison invalide.");
      return;
    }

    setIsSaving(true);
    try {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ selection, locked: true }));
      } catch {
        // Ignorer si le stockage local est indisponible
      }

      if (profile?.id) {
        const { error } = await supabase
          .from("profiles")
          .update({
            series: selection.series,
            lv1: selection.lv1,
            lv2: selection.lv2 ?? null,
            classical_option: selection.classicalOption ?? null,
            l2_option: selection.l2Option ?? null,
            include_greek_in_l1a: selection.includeGreekInL1A ?? false,
            track_locked: true,
          })
          .eq("id", profile.id);

        if (error && !/column/i.test(error.message || "")) {
          throw error;
        }
      }

      setLockedSelection(selection);
      onCompleted?.(selection);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de la validation.");
    } finally {
      setIsSaving(false);
    }
  }

  if (lockedSelection) {
    const spaces = buildLiterarySubjects(lockedSelection);
    const activeSpace =
      spaces.find((s) => s.id === selectedSubjectId) ?? spaces[0];

    return (
      <div className="mx-auto max-w-4xl p-4 space-y-5">
        <div className="rounded-xl border border-emerald-500/30 bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">
              Terminale {lockedSelection.series} — Espace élève verrouillé
            </h2>
            <p className="text-xs text-slate-400">
              LV1 : {lockedSelection.lv1}
              {lockedSelection.lv2 ? ` · LV2 : ${lockedSelection.lv2}` : ""}
              {lockedSelection.classicalOption ? ` · Option : ${lockedSelection.classicalOption}` : ""}
              {lockedSelection.l2Option ? ` · Option L2 : ${lockedSelection.l2Option}` : ""}
            </p>
          </div>
          <span className="rounded-full bg-emerald-600/20 px-3 py-1 text-xs font-semibold text-emerald-300">
            Choix définitif
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {spaces.map((space) => (
            <button
              key={space.id}
              type="button"
              onClick={() => setSelectedSubjectId(space.id)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeSpace?.id === space.id
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {space.label}
            </button>
          ))}
        </div>

        {activeSpace && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <h3 className="text-base font-bold">{activeSpace.label}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeSpace.sections.map((section) => (
                <div
                  key={section}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-sm text-slate-200"
                >
                  {section}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleConfirmTrack(e)}
      className="mx-auto max-w-3xl p-4 space-y-5 rounded-xl border border-slate-800 bg-slate-900/70"
    >
      <div>
        <h2 className="text-lg font-bold">Configuration de ta série littéraire</h2>
        <p className="text-xs text-slate-400">
          Attention : après validation, tes choix de série et de langues seront verrouillés.
        </p>
      </div>

      {/* 1. Série */}
      <div className="space-y-2">
        <label className="block text-sm font-semibold">1. Choisis ta série</label>
        <div className="flex flex-wrap gap-2">
          {LITERARY_SERIES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleSeriesChange(s)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold ${
                series === s
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              Terminale {s}
            </button>
          ))}
        </div>
      </div>

      {/* 2. LV1 */}
      <div className="space-y-2">
        <label className="block text-sm font-semibold">2. Langue vivante 1 (LV1)</label>
        <select
          value={lv1}
          onChange={(e) => handleLv1Change(e.target.value as ModernLanguage)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
        >
          {MODERN_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </div>

      {/* Option exclusive L2 : LV2 ou Économie générale */}
      {series === "L2" && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold">3. Option autorisée en L2</label>
          <div className="flex flex-wrap gap-2">
            {(["Économie générale", "LV2"] as L2Option[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setL2Option(opt)}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold ${
                  l2Option === opt
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* LV2 (si applicable) */}
      {(series === "L1B" || series === "L'1" || (series === "L2" && l2Option === "LV2")) && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold">Langue vivante 2 (LV2 ≠ LV1)</label>
          <select
            value={lv2 ?? ""}
            onChange={(e) => setLv2(e.target.value as ModernLanguage)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
          >
            {allowedLv2.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Langues anciennes séparées (L1A / L1B) */}
      {(series === "L1A" || series === "L1B") && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold">Langue ancienne (option)</label>
          <select
            value={classicalOption ?? "Latin"}
            onChange={(e) => setClassicalOption(e.target.value as ClassicalLanguage)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
          >
            {CLASSICAL_LANGUAGES.filter((c) => c !== "Grec").map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          {series === "L1A" && (
            <label className="flex items-center gap-2 pt-1 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={includeGreekInL1A}
                onChange={(e) => setIncludeGreekInL1A(e.target.checked)}
              />
              Inclure Grec (Terminale L1A)
            </label>
          )}
        </div>
      )}

      {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

      <button
        type="submit"
        disabled={isSaving}
        className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {isSaving ? "Validation..." : "Valider définitivement mon parcours"}
      </button>
    </form>
  );
}

export default LiteraryTrackOnboarding;
