import {
  classStandingOptions,
  createDefaultPreferences,
  traitDefinitions,
  type ClassStanding,
  type StudentPreferences,
  type TraitKey,
} from "../models/preferences";

const storageKey = "studentPreferences";

export async function loadPreferences(): Promise<StudentPreferences> {
  const value = await chrome.storage.local.get(storageKey);
  return normalizePreferences(value[storageKey]);
}

export async function savePreferences(preferences: StudentPreferences): Promise<void> {
  await chrome.storage.local.set({ [storageKey]: preferences });
}

export async function resetPreferences(): Promise<StudentPreferences> {
  const defaults = createDefaultPreferences();
  await savePreferences(defaults);
  return defaults;
}

function keepKnown<T extends string>(value: unknown, allowed: ReadonlyArray<T>): T[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is T => typeof item === "string" && allowed.includes(item as T));
}

/** Drops unknown or legacy stored values rather than failing to load. */
export function normalizePreferences(value: unknown): StudentPreferences {
  const defaults = createDefaultPreferences();
  if (!value || typeof value !== "object") return defaults;

  const stored = value as Partial<StudentPreferences>;
  const keptStyles = keepKnown<TraitKey>(stored.learningStyles, traitDefinitions.map((trait) => trait.key));
  // Preserve an intentional empty selection, but give a former install whose
  // entire preference list was retired a useful evidence-backed starting point.
  const learningStyles = Array.isArray(stored.learningStyles) && stored.learningStyles.length > 0 && keptStyles?.length === 0
    ? defaults.learningStyles
    : keptStyles ?? defaults.learningStyles;
  const classStanding = classStandingOptions.includes(stored.classStanding as ClassStanding)
    ? (stored.classStanding as ClassStanding)
    : null;

  return {
    version: 3,
    // Absent stays absent: an unset academic year is a valid, private choice,
    // so it must never fall back to a default value.
    classStanding,
    learningStyles,
  };
}
