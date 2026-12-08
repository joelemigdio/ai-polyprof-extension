/** @vitest-environment jsdom */

import { describe, expect, it } from "vitest";
import type { CourseProfessorComparison } from "../models/professor";
import { createDefaultPreferences, type StudentPreferences } from "../models/preferences";
import { CourseProfessorComparisonView } from "./course-hover-card";

const comparisons: CourseProfessorComparison[] = [
  {
    instructor: { instructorName: "Ada Lovelace", displayName: "Ada Lovelace", source: "currently-visible-section" },
    professorId: "ada",
    professorName: "Ada Lovelace",
    overallRating: 3.6,
    clarityRating: 3.4,
    supportRating: 3.2,
    reviewCount: 4,
    preferenceFit: 96,
    fitLine: "Fits: Detailed visual slides",
    matchedTraits: ["visual-slides"],
    conflictingTraits: [],
    workload: null,
    difficulty: null,
    clarity: null,
    flexibility: null,
    reviewThemes: ["visual-slides"],
    tags: ["Uploads Slides"],
  },
  {
    instructor: { instructorName: "Grace Hopper", displayName: "Grace Hopper", source: "currently-visible-section" },
    professorId: "grace",
    professorName: "Grace Hopper",
    overallRating: 4,
    clarityRating: 4,
    supportRating: 3.8,
    reviewCount: 12,
    preferenceFit: 35,
    fitLine: "Fits: Recorded lectures",
    matchedTraits: [],
    conflictingTraits: [],
    workload: null,
    difficulty: null,
    clarity: null,
    flexibility: null,
    reviewThemes: ["recorded-lectures"],
    tags: ["Recorded Lectures"],
  },
];

function render(learningStyles: StudentPreferences["learningStyles"] = ["visual-slides"]): HTMLElement {
  return CourseProfessorComparisonView({
    document,
    comparisons,
    preferences: { ...createDefaultPreferences(), learningStyles },
    onBack: () => undefined,
  });
}

describe("CourseProfessorComparisonView", () => {
  it("shows a transparent best-fit insight and keeps it aligned with Best fit sorting", () => {
    const view = render();

    expect(view.textContent).toContain("Personalized comparison");
    expect(view.textContent).toContain("Ada Lovelace has the strongest available match at 96% fit.");
    expect(view.textContent).toContain("Matches your highest priority: detailed visual slides.");
    expect(view.textContent).toContain("Evidence shown: 4 reviews.");
    expect(view.querySelector<HTMLButtonElement>(".comparison-sort-option[aria-pressed='true']")?.textContent).toBe("Best fit");
    expect(view.querySelector<HTMLElement>(".comparison h3")?.textContent).toBe("Ada Lovelace");

    const overall = [...view.querySelectorAll<HTMLButtonElement>(".comparison-sort-option")]
      .find((button) => button.textContent === "Overall rating")!;
    overall.click();
    expect(overall.getAttribute("aria-pressed")).toBe("true");
    expect(view.querySelector<HTMLElement>(".comparison h3")?.textContent).toBe("Grace Hopper");
  });

  it("does not present a winner when learning-style preferences are unset", () => {
    const view = render([]);

    expect(view.textContent).toContain("Set learning-style preferences in PolyProf to see a personalized comparison.");
    expect(view.textContent).not.toContain("Personalized comparison");
    expect(view.querySelector<HTMLButtonElement>(".comparison-sort-option[aria-pressed='true']")?.textContent).toBe("Overall rating");
  });

  it("does not call the only visible instructor a recommendation", () => {
    const view = CourseProfessorComparisonView({
      document,
      comparisons: [comparisons[0]],
      preferences: { ...createDefaultPreferences(), learningStyles: ["visual-slides"] },
      onBack: () => undefined,
    });

    expect(view.textContent).toContain("Only one instructor is currently visible");
    expect(view.textContent).not.toContain("Personalized comparison");
    expect(view.querySelector(".comparison-sort")).toBeNull();
  });
});
