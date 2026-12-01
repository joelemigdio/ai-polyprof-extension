/**
 * PolyRatings' own `gradeLevel` vocabulary, used verbatim so reviews can be
 * bucketed by a string compare with no mapping layer to drift.
 */
export type ClassStanding = "Freshman" | "Sophomore" | "Junior" | "Senior" | "5th/6th Year" | "Grad Student";

/** Ordered youngest to oldest; adjacency in the cohort fallback is a step here. */
export const classStandingOptions: ReadonlyArray<ClassStanding> = [
  "Freshman",
  "Sophomore",
  "Junior",
  "Senior",
  "5th/6th Year",
  "Grad Student",
];

/**
 * Teaching characteristics. Professors are tagged with the same keys so the
 * matcher can intersect a student's selections with a professor's traits.
 */
export type TraitKey =
  | "structured"
  | "visual-slides"
  | "responsive"
  | "recorded-lectures"
  | "available-outside-class"
  | "flexible-deadlines"
  | "flexible-attendance"
  | "extra-credit";

export interface TraitDefinition {
  key: TraitKey;
  /** Shown on chips and in the learning-style list. */
  label: string;
  /** Shown in a professor card's "Fits:" line; capitalized when it leads. */
  fitPhrase: string;
  /** Shown when a student wants this trait but the professor is weak on it. */
  weakPhrase: string;
}

export const traitDefinitions: ReadonlyArray<TraitDefinition> = [
  { key: "structured", label: "Structured deadlines", fitPhrase: "structured deadline policy", weakPhrase: "less structured deadlines" },
  { key: "visual-slides", label: "Detailed visual slides", fitPhrase: "detailed visual slides", weakPhrase: "fewer posted materials" },
  { key: "responsive", label: "Responsive to questions", fitPhrase: "quick responses", weakPhrase: "slower to answer questions" },
  { key: "recorded-lectures", label: "Recorded lectures", fitPhrase: "recorded lectures", weakPhrase: "fewer posted recordings" },
  { key: "available-outside-class", label: "Available outside class", fitPhrase: "available outside class", weakPhrase: "less availability outside class" },
  { key: "flexible-deadlines", label: "Flexible deadlines", fitPhrase: "flexible deadline policy", weakPhrase: "less flexibility with deadlines" },
  { key: "flexible-attendance", label: "Flexible attendance", fitPhrase: "flexible attendance policy", weakPhrase: "less flexible attendance" },
  { key: "extra-credit", label: "Extra credit opportunities", fitPhrase: "extra credit opportunities", weakPhrase: "fewer extra credit opportunities" },
];

export interface StudentPreferences {
  version: 3;
  /**
   * Null until the student opts in. The spec asks for academic year only when
   * peer-based recommendations are wanted, so this stays unset by default and
   * recommendations fall back to the whole review corpus without it.
   */
  classStanding: ClassStanding | null;
  /**
   * Ordered most important first. The position is the student's ranking, so
   * reordering this array is what changes how much each style counts.
   */
  learningStyles: TraitKey[];
}

/**
 * Converts the student's ranking into weights that sum to 1, decaying linearly
 * so the top choice outweighs the last. With three styles the split is
 * 50/33/17, which is enough for a reorder to visibly change the ranking.
 */
export function traitWeights(styles: TraitKey[]): Map<TraitKey, number> {
  const total = (styles.length * (styles.length + 1)) / 2;
  if (total === 0) return new Map();
  return new Map(styles.map((key, index) => [key, (styles.length - index) / total]));
}

/**
 * Every default has a direct correspondence to a PolyRatings tag, so a fresh
 * install can make evidence-based comparisons rather than guess at workload,
 * grading fairness, or lab format.
 */
export const defaultStudentPreferences: StudentPreferences = {
  version: 3,
  classStanding: null,
  learningStyles: ["visual-slides", "responsive", "structured"],
};

export function createDefaultPreferences(): StudentPreferences {
  return structuredClone(defaultStudentPreferences);
}

export function traitLabel(key: TraitKey): string {
  return traitDefinitions.find((trait) => trait.key === key)?.label ?? key;
}

export function traitFitPhrase(key: TraitKey): string {
  return traitDefinitions.find((trait) => trait.key === key)?.fitPhrase ?? key;
}

export function traitWeakPhrase(key: TraitKey): string {
  return traitDefinitions.find((trait) => trait.key === key)?.weakPhrase ?? key;
}
