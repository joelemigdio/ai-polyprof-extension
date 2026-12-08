import { formatRating, ratingScaleMax, type Course, type CourseProfessorComparison } from "../models/professor";
import { traitLabel, type StudentPreferences } from "../models/preferences";
import {
  comparisonLeaders,
  rankCourseProfessorComparisons,
  type CourseComparisonSort,
} from "../services/course-professor-comparison";

export interface CourseHoverCardProps {
  document: Document;
  course: Course;
  comparisons: CourseProfessorComparison[];
  onCompare: (event: Event) => void;
}

function element(document: Document, tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function availability(comparison: CourseProfessorComparison): string {
  if (comparison.overallRating === null || comparison.reviewCount === null) return "No ratings available yet";
  const reviews = `${comparison.reviewCount} ${comparison.reviewCount === 1 ? "review" : "reviews"}`;
  return `★ ${formatRating(comparison.overallRating)} • ${reviews}`;
}

function preferenceLine(comparison: CourseProfessorComparison): string {
  if (comparison.overallRating === null) return "PolyRatings data unavailable";
  if (comparison.preferenceFit === null) return "Set learning-style preferences to personalize this comparison.";
  if (comparison.matchedTraits.length > 0) {
    return `${comparison.preferenceFit}% preference fit • Matches ${comparison.matchedTraits.map(traitLabel).join(", ")}`;
  }
  return `${comparison.preferenceFit}% preference fit • No selected teaching-preference tags are available yet`;
}

/**
 * Reusable content-script presentation for a locally detected course. It
 * deliberately identifies instructors as currently visible, never as every
 * person offering the course during the term.
 */
export function CourseHoverCard(props: CourseHoverCardProps): HTMLElement {
  const body = element(props.document, "div", "body course-body");
  body.append(element(
    props.document,
    "p",
    "course-disclosure",
    "Professors below are from the sections currently visible in Student Center; this is not a complete term listing.",
  ));

  const professors = element(props.document, "section", "course-professors");
  professors.append(element(props.document, "h3", undefined, "Professors in visible sections"));
  if (props.comparisons.length === 0) {
    professors.append(element(props.document, "p", "unrated", "No instructor is available in the current course view."));
  } else {
    for (const comparison of props.comparisons) {
      const item = element(props.document, "article", "course-professor");
      item.append(
        element(props.document, "p", "prof-name", comparison.instructor.displayName),
        element(props.document, "p", "prof-meta", availability(comparison)),
      );
      item.append(element(props.document, "p", "course-themes", preferenceLine(comparison)));
      if (comparison.tags.length > 0) {
        item.append(element(props.document, "p", "course-themes", comparison.tags.join(" • ")));
      }
      if (comparison.reviewThemes.length > 0) {
        item.append(element(props.document, "p", "course-themes", `Review themes: ${comparison.reviewThemes.join(", ")}`));
      }
      professors.append(item);
    }
  }
  body.append(professors);

  const compare = element(props.document, "button", "compare", "Compare Professors") as HTMLButtonElement;
  compare.type = "button";
  compare.disabled = props.comparisons.length === 0;
  compare.addEventListener("click", props.onCompare);
  body.append(compare);
  return body;
}

export interface CourseComparisonViewProps {
  document: Document;
  comparisons: CourseProfessorComparison[];
  preferences: StudentPreferences;
  onBack: (event: Event) => void;
}

function metricRow(
  document: Document,
  label: string,
  value: number | null,
  isLeader: boolean,
): HTMLElement {
  const row = element(document, "div", "metric");
  row.append(element(document, "span", "metric-label", label));
  const reading = element(
    document,
    "span",
    isLeader ? "metric-value is-leader" : "metric-value",
    value === null ? "Not rated" : formatRating(value),
  );
  if (isLeader) reading.title = `Highest ${label.toLowerCase()} of the professors compared`;
  row.append(reading);
  return row;
}

function rankedPriority(preferences: StudentPreferences, trait: string): string {
  const index = preferences.learningStyles.indexOf(trait as StudentPreferences["learningStyles"][number]);
  return index === 0 ? "highest" : `number ${index + 1}`;
}

function personalizedInsight(
  document: Document,
  comparison: CourseProfessorComparison,
  preferences: StudentPreferences,
): HTMLElement {
  const insight = element(document, "section", "comparison-insight");
  insight.append(element(document, "h3", undefined, "Personalized comparison"));
  insight.append(element(
    document,
    "p",
    "comparison-insight-lead",
    `${comparison.instructor.displayName} has the strongest available match at ${comparison.preferenceFit}% fit.`,
  ));

  const topMatch = preferences.learningStyles.find((trait) => comparison.matchedTraits.includes(trait));
  if (topMatch) {
    insight.append(element(
      document,
      "p",
      undefined,
      `Matches your ${rankedPriority(preferences, topMatch)} priority: ${traitLabel(topMatch).toLowerCase()}.`,
    ));
  } else {
    insight.append(element(
      document,
      "p",
      undefined,
      "No selected teaching preference is recorded for this professor, so the fit is based on the available ratings.",
    ));
  }
  if (comparison.conflictingTraits.length > 0) {
    insight.append(element(
      document,
      "p",
      "comparison-tradeoff",
      `Potential tradeoff: ${comparison.conflictingTraits.map(traitLabel).join(", ")}.`,
    ));
  }
  if (comparison.reviewCount !== null) {
    insight.append(element(
      document,
      "p",
      "comparison-evidence",
      `Evidence shown: ${comparison.reviewCount} ${comparison.reviewCount === 1 ? "review" : "reviews"}.`,
    ));
  }

  const methodology = element(document, "details", "comparison-methodology");
  methodology.append(
    element(document, "summary", undefined, "How this comparison is ranked"),
    element(
      document,
      "p",
      undefined,
      "Best fit combines your ranked teaching preferences (65%) with overall and clarity ratings (35%). It is decision support, not a guarantee of a particular course experience.",
    ),
  );
  insight.append(methodology);
  return insight;
}

function comparisonItem(
  document: Document,
  comparison: CourseProfessorComparison,
  leaders: ReturnType<typeof comparisonLeaders>,
): HTMLElement {
  const item = element(document, "article", "comparison");
  const head = element(document, "div", "comparison-head");
  head.append(element(document, "h3", undefined, comparison.instructor.displayName));
  if (comparison.reviewCount !== null) {
    head.append(element(
      document,
      "span",
      "comparison-count",
      `${comparison.reviewCount} ${comparison.reviewCount === 1 ? "review" : "reviews"}`,
    ));
  }
  item.append(head);

  if (comparison.professorId === null) {
    item.append(element(document, "p", "unrated", "No unambiguous PolyRatings match for this name."));
    return item;
  }

  const metrics = element(document, "div", "metrics");
  metrics.append(
    metricRow(document, "Overall", comparison.overallRating, comparison.overallRating !== null && comparison.overallRating === leaders.overallRating),
    metricRow(document, "Presents clearly", comparison.clarityRating, comparison.clarityRating !== null && comparison.clarityRating === leaders.clarityRating),
    metricRow(document, "Recognizes struggles", comparison.supportRating, comparison.supportRating !== null && comparison.supportRating === leaders.supportRating),
  );
  item.append(metrics);
  item.append(element(document, "p", "comparison-traits", preferenceLine(comparison)));
  if (comparison.conflictingTraits.length > 0) {
    item.append(element(
      document,
      "p",
      "comparison-traits",
      `Potential tradeoff: ${comparison.conflictingTraits.map(traitLabel).join(", ")}`,
    ));
  }
  if (comparison.reviewThemes.length > 0) {
    item.append(element(document, "p", "course-themes", `Review themes: ${comparison.reviewThemes.join(", ")}`));
  }
  if (comparison.tags.length > 0) {
    const tags = element(document, "div", "tags");
    for (const tag of comparison.tags) tags.append(element(document, "span", "tag", tag));
    item.append(tags);
  }
  return item;
}

/** Side-by-side comparison over the metrics PolyRatings actually measures. */
export function CourseProfessorComparisonView(props: CourseComparisonViewProps): HTMLElement {
  const body = element(props.document, "div", "body course-body");
  const back = element(props.document, "button", "back", "← Back to course") as HTMLButtonElement;
  back.type = "button";
  back.addEventListener("click", props.onBack);
  body.append(back);

  if (props.comparisons.length === 0) {
    body.append(element(props.document, "p", "unrated", "No professor comparison data is available for the current course view."));
    return body;
  }

  const comparable = props.comparisons.filter((comparison) => (
    comparison.professorId !== null && comparison.overallRating !== null && comparison.preferenceFit !== null
  ));
  const canPersonalize = props.preferences.learningStyles.length > 0 && comparable.length >= 2;
  if (props.comparisons.length === 1) {
    body.append(element(
      props.document,
      "p",
      "comparison-context",
      "Only one instructor is currently visible. Ratings and fit are shown for context; this is not a personalized recommendation.",
    ));
  } else if (props.preferences.learningStyles.length === 0) {
    body.append(element(
      props.document,
      "p",
      "comparison-context",
      "Set learning-style preferences in PolyProf to see a personalized comparison.",
    ));
  } else if (canPersonalize) {
    const best = rankCourseProfessorComparisons(comparable, "preference-fit")[0];
    if (best) body.append(personalizedInsight(props.document, best, props.preferences));
  } else {
    body.append(element(
      props.document,
      "p",
      "comparison-context",
      "Personalized comparison is unavailable until at least two visible instructors have matched PolyRatings data.",
    ));
  }

  let activeSort: CourseComparisonSort = canPersonalize ? "preference-fit" : "overall";
  const leaders = comparisonLeaders(props.comparisons);
  const list = element(props.document, "div", "comparison-list");
  const renderList = () => {
    list.replaceChildren(...rankCourseProfessorComparisons(props.comparisons, activeSort)
      .map((comparison) => comparisonItem(props.document, comparison, leaders)));
  };

  if (props.comparisons.length > 1) {
    const controls = element(props.document, "div", "comparison-sort");
    controls.append(element(props.document, "span", "comparison-sort-label", "Sort professors by"));
    const options = element(props.document, "div", "comparison-sort-options");
    const buttons = new Map<CourseComparisonSort, HTMLButtonElement>();
    const updateSort = (sort: CourseComparisonSort) => {
      activeSort = sort;
      for (const [option, button] of buttons) button.setAttribute("aria-pressed", String(option === activeSort));
      renderList();
    };
    for (const [sort, label] of [
      ["preference-fit", "Best fit"],
      ["overall", "Overall rating"],
      ["review-count", "Most reviews"],
    ] as const) {
      const button = element(props.document, "button", "comparison-sort-option", label) as HTMLButtonElement;
      button.type = "button";
      button.setAttribute("aria-pressed", String(sort === activeSort));
      button.addEventListener("click", () => updateSort(sort));
      buttons.set(sort, button);
      options.append(button);
    }
    controls.append(options);
    body.append(controls);
  }

  renderList();
  body.append(list);

  body.append(element(
    props.document,
    "p",
    "note",
    `All scores are PolyRatings values out of ${ratingScaleMax}. "Recognizes struggles" is how well students felt the professor noticed when they were stuck, not how hard the course is.`,
  ));
  return body;
}
