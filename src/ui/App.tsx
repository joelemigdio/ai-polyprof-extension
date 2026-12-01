import { useCallback, useEffect, useMemo, useState } from "react";
import type { CourseOffering, Professor } from "../models/professor";
import type { FavoriteClass } from "../models/favorites";
import { createDefaultPreferences, traitLabel, type StudentPreferences } from "../models/preferences";
import { polyratingsDataService } from "../services/polyratings-data-service";
import { loadFavorites, removeFavorite } from "../services/favorites-storage";
import { loadPreferences } from "../services/preference-storage";
import { AppHeader } from "./AppHeader";
import { ComparisonScreen } from "./ComparisonScreen";
import { DashboardScreen } from "./DashboardScreen";
import { DetailScreen } from "./DetailScreen";
import { FavoritesScreen } from "./FavoritesScreen";
import { courseForFavorite, professorForFavorite } from "./favorite-navigation";
import { MatchingBanner } from "./MatchingBanner";
import { PreferencesScreen } from "./PreferencesScreen";
import { ResultsScreen } from "./ResultsScreen";

type View = "home" | "results" | "detail" | "preferences" | "favorites" | "compare";
type ReturnView = "home" | "results" | "favorites";

export function App() {
  const [professors, setProfessors] = useState<Professor[]>([]);
  const [courses, setCourses] = useState<CourseOffering[]>([]);
  const [preferences, setPreferences] = useState<StudentPreferences>(createDefaultPreferences);
  const [favorites, setFavorites] = useState<FavoriteClass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>("home");
  const [selectedCourse, setSelectedCourse] = useState<CourseOffering | null>(null);
  const [selectedProfessor, setSelectedProfessor] = useState<Professor | null>(null);
  const [resultsReturnView, setResultsReturnView] = useState<"home" | "favorites">("home");
  const [detailReturnView, setDetailReturnView] = useState<ReturnView>("home");

  useEffect(() => {
    void Promise.all([
      loadPreferences().catch(() => createDefaultPreferences()),
      loadFavorites().catch(() => [] as FavoriteClass[]),
    ])
      .then(([storedPreferences, storedFavorites]) => {
        setPreferences(storedPreferences);
        setFavorites(storedFavorites);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const professorsById = useMemo(
    () => new Map(professors.map((professor) => [professor.id, professor])),
    [professors],
  );

  const courseProfessors = useMemo(() => {
    if (!selectedCourse) return [];
    return selectedCourse.professorIds
      .map((id) => professorsById.get(id))
      .filter((professor): professor is Professor => Boolean(professor));
  }, [professorsById, selectedCourse]);

  const openProfessorProfile = useCallback(async (professor: Professor, returnView: ReturnView) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const detail = await polyratingsDataService.getProfessorDetail(professor.id);
      setProfessors((current) => current.map((entry) => entry.id === detail.id ? detail : entry));
      setSelectedProfessor(detail);
    } catch {
      // Keep the profile usable if the individual review request fails.
      setSelectedProfessor(professor);
    } finally {
      setDetailReturnView(returnView);
      setView("detail");
      setIsLoading(false);
    }
  }, []);

  const openFavorite = useCallback(async (favorite: FavoriteClass, returnView: "home" | "favorites") => {
    setIsLoading(true);
    setLoadError(null);
    try {
      // The dashboard does not need the full index. Fetch it only when the
      // student opens a saved course, then retain it for the popup session.
      const [nextProfessors, nextCourses] = professors.length > 0 && courses.length > 0
        ? [professors, courses]
        : await Promise.all([
          polyratingsDataService.getProfessorResults(),
          polyratingsDataService.getCourseOfferings(),
        ]);
      setProfessors(nextProfessors);
      setCourses(nextCourses);

      const course = courseForFavorite(favorite, nextCourses, nextProfessors);
      if (!course) {
        setLoadError("PolyRatings no longer lists this saved class or professor. Its saved rating is still shown in Favorites, where you can remove it if you no longer need it.");
        return;
      }
      setSelectedCourse(course);
      const savedProfessor = favorite.kind === "section"
        ? professorForFavorite(favorite, nextProfessors)
        : null;
      if (savedProfessor) {
        await openProfessorProfile(savedProfessor, returnView);
        return;
      }
      setResultsReturnView(returnView);
      setView("results");
    } catch {
      setLoadError("PolyProf could not load professor data. Check your connection, then try again.");
    } finally {
      setIsLoading(false);
    }
  }, [courses, openProfessorProfile, professors]);

  const matchingSummary = preferences.learningStyles.length > 0
    ? `${preferences.learningStyles.map((key, index) => (index === 0 ? traitLabel(key) : traitLabel(key).toLowerCase())).join(", ")}.`
    : "no learning style selected yet.";

  return (
    <div className="app">
      <AppHeader
        isPreferencesOpen={view === "preferences"}
        isFavoritesOpen={view === "favorites"}
        favoritesCount={favorites.length}
        onToggle={() => setView(view === "preferences" ? "home" : "preferences")}
        onToggleFavorites={() => setView(view === "favorites" ? "home" : "favorites")}
      />

      {isLoading ? <p className="empty-state">Loading…</p> : null}

      {!isLoading && loadError ? (
        <div className="error-state" role="alert">
          <p className="error-title">Data unavailable</p>
          <p className="error-body">{loadError}</p>
        </div>
      ) : null}

      {!isLoading && !loadError && view === "home" ? (
        <>
          <MatchingBanner summary={matchingSummary} onEdit={() => setView("preferences")} />
          <DashboardScreen
            favorites={favorites}
            onOpenFavorites={() => setView("favorites")}
            onOpenFavorite={(favorite) => void openFavorite(favorite, "home")}
          />
        </>
      ) : null}

      {!isLoading && !loadError && view === "results" && selectedCourse ? (
        <ResultsScreen
          course={selectedCourse}
          professors={courseProfessors}
          preferences={preferences}
          onSelectProfessor={(professor) => void openProfessorProfile(professor, "results")}
          onCompare={() => setView("compare")}
          onBack={() => setView(resultsReturnView)}
        />
      ) : null}

      {!isLoading && !loadError && view === "detail" && selectedProfessor ? (
        <DetailScreen
          professor={selectedProfessor}
          preferences={preferences}
          onBack={() => setView(detailReturnView)}
        />
      ) : null}

      {!isLoading && !loadError && view === "compare" && selectedCourse ? (
        <ComparisonScreen
          course={selectedCourse}
          professors={courseProfessors}
          onBack={() => setView("results")}
        />
      ) : null}

      {!isLoading && !loadError && view === "favorites" ? (
        <FavoritesScreen
          favorites={favorites}
          onRemove={(id) => void removeFavorite(id).then(setFavorites)}
          onOpenFavorite={(favorite) => void openFavorite(favorite, "favorites")}
          onBackHome={() => setView("home")}
        />
      ) : null}

      {!isLoading && !loadError && view === "preferences" ? (
        <PreferencesScreen preferences={preferences} onChange={setPreferences} />
      ) : null}
    </div>
  );
}
