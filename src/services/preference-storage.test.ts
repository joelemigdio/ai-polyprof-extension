import { describe, expect, it } from "vitest";
import { createDefaultPreferences } from "../models/preferences";
import { normalizePreferences } from "./preference-storage";

const defaults = createDefaultPreferences();

describe("normalizePreferences", () => {
  it("returns defaults for anything that is not an object", () => {
    expect(normalizePreferences(undefined)).toEqual(defaults);
    expect(normalizePreferences(null)).toEqual(defaults);
    expect(normalizePreferences("junior")).toEqual(defaults);
    expect(normalizePreferences(7)).toEqual(defaults);
  });

  it("keeps a fully valid stored value intact apart from its current version", () => {
    const stored = {
      version: 3,
      classStanding: "Junior",
      learningStyles: ["recorded-lectures", "visual-slides"],
    };

    expect(normalizePreferences(stored)).toEqual(stored);
  });

  it("preserves learning-style order, since that order is the ranking", () => {
    const first = normalizePreferences({ learningStyles: ["structured", "responsive", "visual-slides"] });
    const second = normalizePreferences({ learningStyles: ["visual-slides", "responsive", "structured"] });

    expect(first.learningStyles).toEqual(["structured", "responsive", "visual-slides"]);
    expect(second.learningStyles).toEqual(["visual-slides", "responsive", "structured"]);
  });

  it("drops unknown and retired choices rather than failing the whole load", () => {
    const result = normalizePreferences({
      learningStyles: ["responsive", "telepathy", "project-heavy", "extra-credit"],
    });

    expect(result.learningStyles).toEqual(["responsive", "extra-credit"]);
  });

  it("keeps the evidence-backed flexible-attendance choice", () => {
    expect(normalizePreferences({ learningStyles: ["flexible-attendance"] }).learningStyles)
      .toEqual(["flexible-attendance"]);
  });

  it("keeps an explicitly emptied list empty instead of restoring defaults", () => {
    expect(normalizePreferences({ learningStyles: [] }).learningStyles).toEqual([]);
  });

  it("gives a retired-only preference list the new evidence-backed defaults", () => {
    expect(normalizePreferences({ learningStyles: ["project-heavy", "labs"] }).learningStyles)
      .toEqual(defaults.learningStyles);
  });

  it("falls back to defaults when a list is the wrong type entirely", () => {
    expect(normalizePreferences({ learningStyles: 5 }).learningStyles).toEqual(defaults.learningStyles);
  });

  it("leaves class standing unset by default, since it is opt-in", () => {
    expect(normalizePreferences({}).classStanding).toBeNull();
    expect(defaults.classStanding).toBeNull();
  });

  it("rejects a class standing outside PolyRatings' vocabulary", () => {
    expect(normalizePreferences({ classStanding: "Fresher" }).classStanding).toBeNull();
    expect(normalizePreferences({ classStanding: "" }).classStanding).toBeNull();
    expect(normalizePreferences({ classStanding: 3 }).classStanding).toBeNull();
  });

  it("accepts every standing PolyRatings actually uses", () => {
    for (const standing of ["Freshman", "Sophomore", "Junior", "Senior", "5th/6th Year", "Grad Student"]) {
      expect(normalizePreferences({ classStanding: standing }).classStanding).toBe(standing);
    }
  });

  it("never restores a class standing the student cleared", () => {
    expect(normalizePreferences({ classStanding: null }).classStanding).toBeNull();
  });

  it("upgrades legacy records and removes retired, unsupported preference choices", () => {
    const result = normalizePreferences({
      version: 2,
      departments: ["CSC"],
      classTimes: ["morning"],
      classStanding: "Senior",
      learningStyles: ["labs", "visual-slides"],
    });

    expect(result).toEqual({
      version: 3,
      classStanding: "Senior",
      learningStyles: ["visual-slides"],
    });
  });
});
