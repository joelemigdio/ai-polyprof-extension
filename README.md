# PolyProf Chrome Extension

A Manifest V3 companion extension for Cal Poly students comparing professors during registration. It works on two surfaces: an in-page card on the Student Center portal and a small popup for saved classes, sections, and preferences.

Both surfaces use **real PolyRatings data** from the public read-only API at `api-prod.polyratings.org`. PolyProf reads the visible course and instructor information needed to add its card, writes nothing back to Student Center, and contains no API keys.

## Current functionality

### On the Student Center portal

- Focusing or hovering a **class row** shows every professor teaching that section, ranked by fit against your saved preferences, each with both ratings and a fit line.
- A **personalized summary** beneath the professor list compares them and explains the best fit.
- Clicking a professor opens a **review summary** — recurring themes, strengths, and concerns counted from their own reviews — alongside their tags and top reviews, with a back action.
- **Save this class** keeps a course or the exact class section, including its instructor, on your favorites list.
- The course card names a **recommended professor** with the cohort and sample size behind the number, and **Compare Professors** shows every visible instructor's real PolyRatings scores side by side.
- Changing a preference in the popup re-renders any open card immediately, with no page reload.
- Instructors with no rating match are listed as "no ratings available yet" rather than hidden.
- If PolyRatings is unreachable, a dismissible notice says so instead of the page looking as though the extension never ran.

### In the popup

- **Dashboard** — a compact Student Center companion with a preview of saved courses and sections. It does not duplicate the university catalog with a second, incomplete search experience.
- **Favorites** — every saved course or exact section, its captured instructor and ratings, and a one-tap remove, reachable from the star in the header.
- **Saved-course details** — opening a saved course shows professors, a comparison, and review summaries based on live PolyRatings data.
- **Preferences** — optional class standing and evidence-backed teaching-characteristic choices, a **priority ranking** for selected styles, quick-preference chips, and a **Clear all my data** control. Preferences persist in `chrome.storage.local`.

### Throughout

- Dual ratings per professor, both on PolyRatings' native **0-4 scale**: overall rating and "presents material clearly".
- A deterministic matching service (`src/services/preference-matching.ts`) converts saved preferences into match percentages, fit lines, ranking, class summaries, and recommendation copy. Changing *or reordering* a preference visibly changes all of them.
- Learning styles are **ranked, not just selected**. Their order is the student's priority, and `traitWeights` decays linearly across it — three styles split 50/33/17 — so the top choice outweighs the last.
- A deterministic review synthesizer (`src/services/review-synthesis.ts`) counts valenced phrases in review text to produce themes, strengths, and concerns. See [How the review summary works](#how-the-review-summary-works).
- Every recommendation discloses its cohort, that cohort's rating, the sample size, and the preferences applied. See [How recommendations are explained](#how-recommendations-are-explained).

## How the review summary works

The summary is **counted, not generated**. `synthesizeReviews` scans each review for multi-word cue phrases grouped into ten topics (lecture clarity, workload, grading, helpfulness, exams, organization, pace, projects, attendance, course materials). Each topic carries separate positive and negative cue lists, and a short negation window flips a cue that is negated in context, so "not very helpful" counts against helpfulness rather than for it.

A topic becomes a **theme** once enough distinct reviews mention it — two for a corpus of six or more reviews, one below that. It becomes a **strength** or a **concern** only when one polarity outweighs the other; a topic reviewers disagree on stays listed as a mixed theme with no claim attached. PolyRatings' own tag counts can corroborate a topic the reviews already raised, but never introduce one.

Consequences worth knowing:

- Every sentence it prints is backed by a counted phrase match, so it cannot assert something the reviews do not say. With no corroboration it prints "no topic came up often enough to call it a pattern" rather than inventing one.
- Matching is literal. "Grading criteria are *unusually* clear" does not match the cue `grading criteria are clear`, so real coverage is a floor, not a ceiling.
- Measured against live PolyRatings data for twelve CSC professors with 20+ reviews each: **12/12 produced themes, 10/12 strengths, 8/12 concerns.**

## How recommendations are explained

`buildPeerAggregate` groups a professor's reviews by the reviewer's academic year and walks a fallback ladder: the student's own year, then the years either side, then every reviewer. A tier is only used once it reaches `minimumCohortSize` (3) — below that a mean describes one identifiable student rather than the professor, so the group is widened instead. The tier that produced the number is always reported, so the UI names the group rather than implying a peer match that was not available.

Sample size drives a confidence band (10+ high, 5+ moderate, below that low), and anything short of a well-populated same-year cohort carries a caveat explaining exactly why.

Class standing is **optional and unset by default**. Without it, recommendations use the whole review corpus and say so.

Two honest limits:

- **Same-year only.** PolyRatings stores `gradeLevel` per review but never the reviewer's major, so a same-major cohort cannot be built from this data at all.
- **A professor loaded from the index alone has no review text**, so its overall rating over `numEvals` is reported as the all-reviewers aggregate rather than being mistaken for an unrated professor.

## Deliberate limits

- **No AI model is called.** Review summaries are deterministic phrase counts and fit lines use a disclosed tag vocabulary. This keeps the explanation inspectable and avoids putting a model-provider key in a browser extension.
- **The popup is not a course catalog.** Use Student Center to discover sections and save the options you care about. This avoids duplicating enrollment search with incomplete or stale information.
- **Peer cohorts are same-year only.** PolyRatings records each reviewer's `gradeLevel` but never their major, so the spec's same-*major* cohort is not buildable from this source. Recommendations say which group they used rather than implying a major match.
- **Preference matching is tag-backed, not mind-reading.** It currently supports slides/handouts, recorded lectures, response time, availability outside class, deadline policy, extra credit, and course structure. It does not claim to determine workload, grading fairness, labs, or exam style from missing data.
- **Favorites are local only.** They live in `chrome.storage.local`, are not synced, and can represent a course or exact class section.
- **Student Center markup can change.** See [Student Center adapter assumptions](docs/STUDENT_CENTER_ADAPTER_ASSUMPTIONS.md), and test against the supported registration pages before each release.

## Architecture

```
src/
├── models/       # Professor, course, review, favorite, and preference domain types
├── data/         # Generated quarter->semester course crosswalk and lookup helpers
├── background/   # MV3 service worker: PolyRatings fetching and caching
├── services/     # Data-service boundary, PolyRatings client, preference matching,
│                 # review synthesis, preferences and favorites storage
├── content/      # Student Center detection, adapter, hover card, failure notice
└── ui/           # React popup: five screens plus shared cards, pills, and icons
public/
├── icons/        # Generated toolbar icons
└── manifest.json # Manifest V3 configuration
```

The `ProfessorDataService` interface is the seam between the UI and the data source. `polyratingsDataService` implements it against the live API and backs both the popup and in-page cards.

### How real data is fetched

Content scripts do not call PolyRatings directly. They message the background service worker, which runs on the extension origin and so is not subject to the Student Center page's `connect-src` policy. The worker caches the 2,473-professor index in `chrome.storage.local` for 24 hours (PolyRatings regenerates nightly) and per-professor reviews in `chrome.storage.session`, and serves a stale index if the API is unreachable.

### Course numbers

Cal Poly renumbered every course for the Fall 2026 semester conversion, so a class on screen reads `CSC 3449` while its reviews are filed under `CSC 349`. The renumbering was not arithmetic — `CSC 357` became `CSC 2050` — and Cal Poly published no crosswalk, so `scripts/build-course-crosswalk.mjs` derives one from the "Formerly"/"Replaced" notes in the semester catalog:

```sh
npm run build:crosswalk          # all 128 departments
node scripts/build-course-crosswalk.mjs csc cpe   # one or more departments
```

The script asserts a set of hand-verified pairs on every run and fails loudly if the catalog's markup or wording changes. It currently yields 3,579 mappings plus 4,356 course titles, covering 88% of CSC reviews posted since 2024. Unmapped courses fall back to the professor's overall rating rather than showing nothing.

## Tests

211 tests across 12 files, run with `npm test` (which type-checks first). Run `npm run test:coverage` when preparing a release to refresh the coverage report.

Coverage is deliberately uneven, and the shape is the point:

- **Decision logic is near-fully covered**, because it is what the product's claims rest on: `review-synthesis` 98%, `recommendation-explanation` 100%, `peer-cohort` 100%, `polyratings-api` 100%, `preference-matching` 94%, `course-professor-comparison` 90%.
- **The content script is covered at 92%**, including the 951-line Student Center adapter at 97%. That adapter is the most brittle code in the project, since it reads markup the project does not control.
- **React screens are covered by render assertions, not interaction tests.** Screen wiring and event handlers still need a short manual browser check before release.
- **I/O boundaries are intentionally uncovered**: the MV3 service worker, `content-script.ts` bootstrap, and `polyratings-data-service` are thin adapters over `chrome.*` and `fetch`. The pure logic they call is tested directly instead.

## Prerequisites

- Node.js 20 or newer
- Google Chrome or Chromium-based browser

## Install and build

```bash
npm install
npm run build
```

`npm run dev` starts the Vite development server for popup UI iteration. Chrome loads the built `dist/` directory, so re-run `npm run build` after changes before reloading the extension.

## Load locally in Chrome

1. Run `npm run build` from this project directory.
2. Navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right).
4. Select **Load unpacked**.
5. Select this project's `dist` directory.
6. Pin **PolyProf** from Chrome's Extensions menu, then click its icon. You should land on the Student Center companion dashboard.
7. After a code change, run `npm run build` again and click the extension's reload icon on `chrome://extensions`.

## Data and security rules

- Do not add API keys, secrets, or private student data to the extension bundle.
- PolyRatings and its data repository are **AGPL-3.0**. That source-code license is not written authorization to use its service or data in a public extension. Ask PolyRatings for permission before public distribution; the request can be a short email or GitHub issue and the written reply should be saved with release records.
- Keep student preferences and favorites in `chrome.storage.local`.
- See the [privacy-policy draft](docs/PRIVACY_POLICY.md) before submitting to the Chrome Web Store; host a finalized version at a public URL and replace its support-contact placeholder.
- **The hover card now shows real reviews written about real professors.** Ratings are no longer invented there, so the earlier fabrication risk is gone, but real review text can be blunt or personal. Name matching still requires an unambiguous match: two different people share a full name in the data (Chris Clark in CSC and CRP), and such a tie deliberately resolves to no match rather than guessing.
- **Review data is third-party content.** Credit PolyRatings, do not imply an affiliation, and route user questions about a review to the source rather than presenting PolyProf as the reviewer.

## Release notes

Each build handed to testers gets a release note copied from [the release notes template](docs/RELEASE_NOTES_TEMPLATE.md), which includes the install and usage walkthrough testers should follow.

- [0.4.0 (alpha)](docs/releases/0.4.0-alpha.md) — review summaries grounded in review text, favorited classes, and keyboard-reachable hover cards.
- [0.3.0 (alpha)](docs/releases/0.3.0-alpha.md) — all three alpha features on the Poly Portal hover card, plus the four-screen popup.

## PolyRatings research and licensing

See [the repository review](docs/POLYRATINGS_REPOSITORY_REVIEW.md). The reference repository is AGPL-3.0. This project is independent and does not copy its code, assets, or data.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the Vite UI development server. |
| `npm run build` | Type-check and build a loadable extension into `dist/`. |
| `npm run package` | Build, then zip `dist/` into `polyprof-<version>.zip` for handoff. |
| `npm run build:icons` | Regenerate the toolbar icons in `public/icons`. |
| `npm run build:crosswalk` | Rebuild the quarter-to-semester course crosswalk from the catalog. |
| `npm test` | Type-check, then run the test suite. |
| `npm run test:coverage` | Run the suite with line/branch coverage across all of `src/`. |
