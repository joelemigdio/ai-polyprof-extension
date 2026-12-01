import { describe, expect, it } from "vitest";
import type { Professor } from "../models/professor";
import { createDefaultPreferences, type StudentPreferences } from "../models/preferences";
import { buildClassSummary, buildRecommendationReason, matchProfessor, rankProfessors } from "./preference-matching";

function professor(overrides: Partial<Professor> = {}): Professor {
  return {
    id: "test",
    name: "Test Professor",
    firstName: "Test",
    lastName: "Professor",
    department: "CSC",
    courses: ["CSC 101"],
    starRating: 3.2,
    clarityRating: 3.2,
    supportRating: 3,
    reviewCount: 10,
    tags: [],
    traits: ["visual-slides", "structured"],
    weakTraits: [],
    reviews: [],
    ...overrides,
  };
}

function preferences(overrides: Partial<StudentPreferences> = {}): StudentPreferences {
  return { ...createDefaultPreferences(), ...overrides };
}

describe("matchProfessor", () => {
  it("raises the match percent as more selected styles overlap", () => {
    const target = professor({ traits: ["visual-slides", "recorded-lectures"] });
    const narrow = matchProfessor(target, preferences({ learningStyles: ["visual-slides"] }));
    const partial = matchProfessor(target, preferences({ learningStyles: ["visual-slides", "structured"] }));

    expect(narrow.matchPercent).toBeGreaterThan(partial.matchPercent!);
  });

  it("leads the fit line with the traits the student selected", () => {
    const target = professor({ traits: ["structured", "visual-slides"] });

    expect(matchProfessor(target, preferences({ learningStyles: ["visual-slides"] })).fitLine)
      .toBe("Fits: Detailed visual slides, structured deadline policy");
    expect(matchProfessor(target, preferences({ learningStyles: ["structured"] })).fitLine)
      .toBe("Fits: Structured deadline policy, detailed visual slides");
  });

  it("describes the professor even when nothing the student picked matches", () => {
    const target = professor({ traits: ["available-outside-class", "responsive"] });
    const result = matchProfessor(target, preferences({ learningStyles: ["recorded-lectures"] }));

    expect(result.matchedTraits).toEqual([]);
    expect(result.fitLine).toBe("Fits: Available outside class, quick responses");
  });

  it("flags only a weakness the student actually selected", () => {
    const target = professor({ traits: ["visual-slides"], weakTraits: ["structured"] });
    const result = matchProfessor(target, preferences({ learningStyles: ["visual-slides", "structured"] }));

    expect(result.hasCaveat).toBe(true);
    expect(result.fitLine).toBe("Strong fit, but less structured deadlines than preferred");
  });

  it("does not show an unrelated weakness as a caveat", () => {
    const target = professor({ traits: ["visual-slides"], weakTraits: ["structured"] });
    const result = matchProfessor(target, preferences({ learningStyles: ["visual-slides"] }));

    expect(result.hasCaveat).toBe(false);
    expect(result.fitLine).toBe("Fits: Detailed visual slides");
  });

  it("lowers the fit for a corroborated attendance requirement only when flexible attendance is selected", () => {
    const mandatory = professor({ traits: [], weakTraits: ["flexible-attendance"], starRating: 3.5, clarityRating: 3.5 });
    const unknown = professor({ id: "unknown", traits: [], weakTraits: [], starRating: 3.5, clarityRating: 3.5 });
    const flexible = preferences({ learningStyles: ["flexible-attendance"] });

    expect(matchProfessor(mandatory, flexible).matchPercent).toBeLessThan(matchProfessor(unknown, flexible).matchPercent!);
    expect(matchProfessor(mandatory, flexible).fitLine).toBe("Less flexible attendance than preferred");
    expect(matchProfessor(mandatory, preferences({ learningStyles: ["visual-slides"] })).matchPercent)
      .toBe(matchProfessor(unknown, preferences({ learningStyles: ["visual-slides"] })).matchPercent);
  });

  it("withholds a percent until the student selects a learning style", () => {
    const result = matchProfessor(professor(), preferences({ learningStyles: [] }));

    expect(result.matchPercent).toBeNull();
    expect(result.fitLine).toContain("Preferences");
  });
});

describe("rankProfessors", () => {
  it("reorders when the student changes their learning style", () => {
    const recordingsFocused = professor({ id: "recordings", traits: ["recorded-lectures"], starRating: 3.5, clarityRating: 3.5 });
    const slidesFocused = professor({ id: "slides", traits: ["visual-slides"], starRating: 3.5, clarityRating: 3.5 });
    const pool = [recordingsFocused, slidesFocused];

    expect(rankProfessors(pool, preferences({ learningStyles: ["recorded-lectures"] }))[0].id).toBe("recordings");
    expect(rankProfessors(pool, preferences({ learningStyles: ["visual-slides"] }))[0].id).toBe("slides");
  });

  it("breaks ties using the similar-student rating", () => {
    const lowPeer = professor({ id: "low", clarityRating: 3 });
    const highPeer = professor({ id: "high", clarityRating: 4.9 });

    expect(rankProfessors([lowPeer, highPeer], preferences())[0].id).toBe("high");
  });
});

describe("buildRecommendationReason", () => {
  it("names the matched styles so the recommendation is explainable", () => {
    const target = professor({ traits: ["visual-slides", "recorded-lectures"] });
    const reason = buildRecommendationReason(target, preferences({ learningStyles: ["visual-slides", "recorded-lectures"] }));

    expect(reason).toBe("Strongest match for detailed visual slides and recorded lectures — your number 1 priority.");
  });

  it("names which ranked priority the match actually satisfied", () => {
    const target = professor({ traits: ["recorded-lectures"] });
    const reason = buildRecommendationReason(target, preferences({ learningStyles: ["visual-slides", "recorded-lectures"] }));

    expect(reason).toBe("Strongest match for recorded lectures — your number 2 priority.");
  });

  it("omits the priority clause when only one style is selected", () => {
    const target = professor({ traits: ["recorded-lectures"] });
    const reason = buildRecommendationReason(target, preferences({ learningStyles: ["recorded-lectures"] }));

    expect(reason).toBe("Strongest match for recorded lectures.");
  });

  it("says so when the top result matched nothing the student selected", () => {
    const target = professor({ traits: ["visual-slides"] });
    const reason = buildRecommendationReason(target, preferences({ learningStyles: ["recorded-lectures"] }));

    expect(reason).toContain("no selected learning style matched");
    expect(reason).not.toContain("departments");
  });
});

describe("preference importance ranking", () => {
  it("weights the top-ranked style above the bottom-ranked one", () => {
    const topOnly = professor({ traits: ["visual-slides"] });
    const bottomOnly = professor({ traits: ["recorded-lectures"] });
    const ranked = preferences({ learningStyles: ["visual-slides", "structured", "recorded-lectures"] });

    expect(matchProfessor(topOnly, ranked).matchPercent).toBeGreaterThan(
      matchProfessor(bottomOnly, ranked).matchPercent!,
    );
  });

  it("reorders the winner when the student reprioritizes", () => {
    const slides = professor({ id: "slides", traits: ["visual-slides"] });
    const recordings = professor({ id: "recordings", traits: ["recorded-lectures"] });

    const slidesFirst = preferences({ learningStyles: ["visual-slides", "recorded-lectures"] });
    const recordingsFirst = preferences({ learningStyles: ["recorded-lectures", "visual-slides"] });

    expect(rankProfessors([slides, recordings], slidesFirst)[0].id).toBe("slides");
    expect(rankProfessors([slides, recordings], recordingsFirst)[0].id).toBe("recordings");
  });

  it("treats a single selected style as the whole weight", () => {
    const target = professor({ traits: ["recorded-lectures"] });
    const one = matchProfessor(target, preferences({ learningStyles: ["recorded-lectures"] }));
    const full = matchProfessor(professor({ traits: ["recorded-lectures", "visual-slides"] }), preferences({ learningStyles: ["recorded-lectures", "visual-slides"] }));

    expect(one.matchPercent).toBe(full.matchPercent);
  });

  it("still reaches the same ceiling when every ranked style matches", () => {
    const target = professor({ traits: ["visual-slides", "structured", "recorded-lectures"] });
    const match = matchProfessor(target, preferences({ learningStyles: ["visual-slides", "structured", "recorded-lectures"] }));
    const single = matchProfessor(professor({ traits: ["recorded-lectures"] }), preferences({ learningStyles: ["recorded-lectures"] }));

    expect(match.matchPercent).toBe(single.matchPercent);
  });

  it("tells the student when nobody matched their top priority", () => {
    const target = professor({ traits: ["recorded-lectures"] });
    const summary = buildClassSummary([target], preferences({ learningStyles: ["visual-slides", "recorded-lectures"] }));

    expect(summary).toContain("top priority");
    expect(summary).toContain("detailed visual slides");
  });
});
