import { normalizeCourseCode } from "../data/course-crosswalk";
import type { FavoriteClass } from "../models/favorites";
import type { CourseOffering, Professor } from "../models/professor";

function comparableName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLocaleLowerCase()
    .replace(/[^a-z]/gu, "");
}

/** Finds the exact saved professor without guessing between duplicate names. */
export function professorForFavorite(favorite: FavoriteClass, professors: Professor[]): Professor | null {
  if (favorite.professorId) {
    const byId = professors.find((professor) => professor.id === favorite.professorId);
    if (byId) return byId;
  }

  if (!favorite.professorName) return null;
  const name = comparableName(favorite.professorName);
  const matches = professors.filter((professor) => comparableName(professor.name) === name);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Prefer the current course index, but retain a useful path into a saved
 * favorite when a provider later stops listing that course code. A favorite
 * captures a professor ID/name precisely for this situation.
 */
export function courseForFavorite(
  favorite: FavoriteClass,
  courses: CourseOffering[],
  professors: Professor[],
): CourseOffering | null {
  const code = normalizeCourseCode(favorite.courseCode) ?? favorite.courseCode;
  const currentCourse = courses.find((course) => course.code === code);
  if (currentCourse) return currentCourse;

  const professor = professorForFavorite(favorite, professors);
  if (!professor) return null;

  return {
    code,
    title: favorite.courseTitle ?? code,
    department: code.split(/\s+/u)[0] ?? "",
    term: "",
    professorIds: [professor.id],
  };
}
