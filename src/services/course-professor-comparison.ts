import type { CourseInstructor, CourseProfessorComparison, Professor } from "../models/professor";
import { findConfidentProfessor } from "../content/professor-detection";
import type { StudentPreferences } from "../models/preferences";
import { matchProfessor } from "./preference-matching";

const maxComparedTags = 3;

export type CourseComparisonSort = "overall" | "preference-fit" | "review-count";

function findProviderProfessor(instructorName: string, professors: Professor[]): Professor | null {
  return findConfidentProfessor(instructorName, professors);
}

/**
 * Resolves each visible instructor to their PolyRatings record.
 *
 * Every value here comes from the professor index, which the background worker
 * already caches, so a comparison costs no extra network call. Unmatched or
 * ambiguous names resolve to nulls rather than a guess.
 */
export function buildCourseProfessorComparisons(
  instructors: CourseInstructor[],
  professors: Professor[],
  preferences: StudentPreferences,
): CourseProfessorComparison[] {
  return instructors.map((instructor) => {
    const professor = findProviderProfessor(instructor.instructorName, professors);
    const match = professor ? matchProfessor(professor, preferences) : null;

    return {
      instructor,
      professorId: professor?.id ?? null,
      professorName: professor?.name ?? null,
      overallRating: professor?.starRating ?? null,
      clarityRating: professor?.clarityRating ?? null,
      supportRating: professor?.supportRating ?? null,
      reviewCount: professor?.reviewCount ?? null,
      preferenceFit: match?.matchPercent ?? null,
      fitLine: match?.fitLine ?? null,
      matchedTraits: match?.matchedTraits ?? [],
      conflictingTraits: match?.conflictingTraits ?? [],
      // The alpha provider has tags rather than structured numeric trait
      // scores. Keep those unavailable instead of inferring values.
      workload: null,
      difficulty: null,
      clarity: null,
      flexibility: null,
      reviewThemes: professor?.traits ?? [],
      tags: professor?.tags.slice(0, maxComparedTags) ?? [],
    };
  });
}

/**
 * Picks a recommendation from instructors currently visible in Student Center.
 * Preference fit already incorporates ratings; when preferences are empty or
 * tied, use overall rating and review count as deterministic tie-breakers.
 */
export function recommendCourseProfessor(
  comparisons: CourseProfessorComparison[],
): CourseProfessorComparison | null {
  const rated = comparisons.filter((comparison) => comparison.overallRating !== null);
  if (rated.length === 0) return null;
  return rankCourseProfessorComparisons(rated, "preference-fit")[0] ?? null;
}

/**
 * One ordering source for the course comparison card and its personalized
 * insight. This prevents the highlighted best fit from disagreeing with the
 * order students see after choosing that sort.
 */
export function rankCourseProfessorComparisons(
  comparisons: CourseProfessorComparison[],
  sort: CourseComparisonSort,
): CourseProfessorComparison[] {
  return [...comparisons].sort((left, right) => {
    const ratingDifference = (right.overallRating ?? -1) - (left.overallRating ?? -1);
    const reviewDifference = (right.reviewCount ?? -1) - (left.reviewCount ?? -1);
    const fitDifference = (right.preferenceFit ?? -1) - (left.preferenceFit ?? -1);

    if (sort === "preference-fit") {
      if (fitDifference !== 0) return fitDifference;
      if (ratingDifference !== 0) return ratingDifference;
      return reviewDifference;
    }
    if (sort === "review-count") {
      if (reviewDifference !== 0) return reviewDifference;
      if (ratingDifference !== 0) return ratingDifference;
      return fitDifference;
    }
    if (ratingDifference !== 0) return ratingDifference;
    if (reviewDifference !== 0) return reviewDifference;
    return fitDifference;
  });
}

/** Best-rated first for the neutral, pre-comparison course card. */
export function rankComparisons(comparisons: CourseProfessorComparison[]): CourseProfessorComparison[] {
  return rankCourseProfessorComparisons(comparisons, "overall");
}

/**
 * Highest value per metric, used to mark the leader in each row. Returns null
 * for a metric when fewer than two instructors can be compared on it.
 */
export function comparisonLeaders(comparisons: CourseProfessorComparison[]): {
  overallRating: number | null;
  clarityRating: number | null;
  supportRating: number | null;
} {
  function best(pick: (entry: CourseProfessorComparison) => number | null): number | null {
    const values = comparisons.map(pick).filter((value): value is number => value !== null);
    return values.length >= 2 ? Math.max(...values) : null;
  }

  return {
    overallRating: best((entry) => entry.overallRating),
    clarityRating: best((entry) => entry.clarityRating),
    supportRating: best((entry) => entry.supportRating),
  };
}
