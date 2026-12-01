import { describe, expect, it } from "vitest";
import type { FavoriteClass } from "../models/favorites";
import type { CourseOffering, Professor } from "../models/professor";
import { courseForFavorite, professorForFavorite } from "./favorite-navigation";

const professor: Professor = {
  id: "austin",
  name: "Austin Wright",
  firstName: "Austin",
  lastName: "Wright",
  department: "MATH",
  courses: ["MATH 180"],
  starRating: 2.43,
  clarityRating: 2.15,
  supportRating: 2.4,
  reviewCount: 10,
  tags: [],
  traits: [],
  weakTraits: [],
  reviews: [],
};

const favorite: FavoriteClass = {
  id: "MATH 180::austin",
  kind: "course",
  courseCode: "MATH 180",
  courseTitle: "Calculus I",
  professorId: "austin",
  professorName: "Austin Wright",
  starRating: 2.43,
  clarityRating: 2.15,
  savedAt: "2026-12-01T00:00:00.000Z",
};

describe("courseForFavorite", () => {
  it("uses the current course list when it still has the saved course", () => {
    const current: CourseOffering = {
      code: "MATH 180",
      title: "Current title",
      department: "MATH",
      term: "",
      professorIds: ["austin", "another"],
    };

    expect(courseForFavorite(favorite, [current], [professor])).toBe(current);
  });

  it("opens the saved professor when the current course index no longer lists the course", () => {
    expect(courseForFavorite(favorite, [], [professor])).toEqual({
      code: "MATH 180",
      title: "Calculus I",
      department: "MATH",
      term: "",
      professorIds: ["austin"],
    });
  });

  it("does not guess when neither the saved course nor professor remains available", () => {
    expect(courseForFavorite({ ...favorite, professorId: "missing", professorName: "Unknown" }, [], [professor])).toBeNull();
  });

  it("resolves a saved section to its recorded professor", () => {
    expect(professorForFavorite({ ...favorite, kind: "section" }, [professor])).toBe(professor);
  });
});
