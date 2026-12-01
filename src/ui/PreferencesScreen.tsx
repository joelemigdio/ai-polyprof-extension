import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import {
  classStandingOptions,
  traitDefinitions,
  traitLabel,
  traitWeights,
  type ClassStanding,
  type StudentPreferences,
  type TraitKey,
} from "../models/preferences";
import { resetPreferences, savePreferences } from "../services/preference-storage";
import { clearFavorites } from "../services/favorites-storage";
import { MatchingBanner } from "./MatchingBanner";
import { MultiSelect } from "./MultiSelect";

interface PreferencesScreenProps {
  preferences: StudentPreferences;
  onChange: (preferences: StudentPreferences) => void;
}

export function PreferencesScreen({ preferences, onChange }: PreferencesScreenProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [draggedStyle, setDraggedStyle] = useState<TraitKey | null>(null);
  const [keyboardStyle, setKeyboardStyle] = useState<TraitKey | null>(null);
  const [reorderStatus, setReorderStatus] = useState("");
  const learningStyleRef = useRef<HTMLDetailsElement>(null);

  function update(partial: Partial<StudentPreferences>) {
    onChange({ ...preferences, ...partial });
    setStatus(null);
  }

  const weights = traitWeights(preferences.learningStyles);

  /** Moves one selected style while preserving the rest of the student's ranking. */
  function moveStyle(index: number, delta: number) {
    const next = [...preferences.learningStyles];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ learningStyles: next });
    setReorderStatus(`${traitLabel(next[target])} moved to priority ${target + 1}.`);
  }

  function moveStyleTo(style: TraitKey, targetStyle: TraitKey) {
    const from = preferences.learningStyles.indexOf(style);
    const target = preferences.learningStyles.indexOf(targetStyle);
    if (from < 0 || target < 0 || from === target) return;
    const next = [...preferences.learningStyles];
    next.splice(from, 1);
    next.splice(target, 0, style);
    update({ learningStyles: next });
    setReorderStatus(`${traitLabel(style)} moved to priority ${next.indexOf(style) + 1}.`);
  }

  function beginDrag(event: DragEvent<HTMLLIElement>, key: TraitKey) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", key);
    setDraggedStyle(key);
  }

  function dropStyle(event: DragEvent<HTMLLIElement>, target: TraitKey) {
    event.preventDefault();
    const source = event.dataTransfer.getData("text/plain") as TraitKey || draggedStyle;
    if (source && preferences.learningStyles.includes(source)) moveStyleTo(source, target);
    setDraggedStyle(null);
  }

  function handleGripKeyDown(event: KeyboardEvent<HTMLButtonElement>, key: TraitKey, index: number) {
    if (event.key === "Escape" && keyboardStyle === key) {
      event.preventDefault();
      setKeyboardStyle(null);
      setReorderStatus(`Finished reordering ${traitLabel(key)}.`);
      return;
    }
    if (keyboardStyle !== key) return;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveStyle(index, -1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveStyle(index, 1);
    }
  }

  function toggleKeyboardReorder(key: TraitKey) {
    const isActivating = keyboardStyle !== key;
    setKeyboardStyle(isActivating ? key : null);
    setReorderStatus(isActivating
      ? `Reordering ${traitLabel(key)}. Use the up and down arrow keys, then press Enter to finish.`
      : `Finished reordering ${traitLabel(key)}.`);
  }

  async function handleSave() {
    try {
      await savePreferences(preferences);
      setStatus("Preferences saved on this browser.");
    } catch {
      setStatus("Preferences could not be saved. Please try again.");
    }
  }

  async function handleClear() {
    try {
      const [defaults] = await Promise.all([resetPreferences(), clearFavorites()]);
      onChange(defaults);
      setStatus("Saved preferences and favorited classes were cleared.");
    } catch {
      setStatus("Your data could not be cleared. Please try again.");
    }
  }

  function revealLearningStyles() {
    if (!learningStyleRef.current) return;
    learningStyleRef.current.open = true;
    learningStyleRef.current.scrollIntoView({ block: "center" });
  }

  return (
    <div className="screen">
      <MatchingBanner
        summary="Teaching styles that matter to you"
        onEdit={revealLearningStyles}
      />

      <div className="scroll-area">
        <h1 className="prefs-title">Class &amp; Professor Preferences</h1>
        <p className="prefs-intro">
          Choose the teaching characteristics that matter most. PolyProf uses them when it compares instructors on a
          Student Center class page.
        </p>

        <div className="field">
          <label className="section-label" htmlFor="class-standing">Class standing</label>
          <p className="prefs-hint">
            Optional. Used only to compare you against reviewers in your year. Leave it unset and
            recommendations use every reviewer instead.
          </p>
          <select
            className="standing-select"
            id="class-standing"
            value={preferences.classStanding ?? ""}
            onChange={(event) =>
              update({ classStanding: event.target.value === "" ? null : (event.target.value as ClassStanding) })
            }
          >
            <option value="">Prefer not to say</option>
            {classStandingOptions.map((standing) => (
              <option key={standing} value={standing}>{standing}</option>
            ))}
          </select>
        </div>

        <MultiSelect<TraitKey>
          ref={learningStyleRef}
          label="Learning style"
          placeholder="No preference set"
          options={traitDefinitions.map((trait) => ({ value: trait.key, label: trait.label }))}
          selected={preferences.learningStyles}
          onChange={(learningStyles) => update({ learningStyles })}
        />

        {preferences.learningStyles.length > 1 ? (
          <div className="field">
            <p className="section-label" id="priority-label">Preference priority</p>
            <p className="prefs-hint">
              Ranked most important first. Drag the grip to reorder; keyboard users can activate a grip and use the arrow keys.
            </p>
            <ol className="rank-list" aria-labelledby="priority-label">
              {preferences.learningStyles.map((key, index) => (
                <li
                  className={`rank-item${draggedStyle === key ? " is-dragging" : ""}`}
                  key={key}
                  draggable
                  onDragStart={(event) => beginDrag(event, key)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => dropStyle(event, key)}
                  onDragEnd={() => setDraggedStyle(null)}
                >
                  <button
                    className="rank-grip"
                    type="button"
                    aria-label={keyboardStyle === key
                      ? `Finish reordering ${traitLabel(key)}`
                      : `Reorder ${traitLabel(key)}. Press Enter, then use the up and down arrow keys.`}
                    aria-pressed={keyboardStyle === key}
                    onKeyDown={(event) => handleGripKeyDown(event, key, index)}
                    onClick={() => toggleKeyboardReorder(key)}
                    title={`Reorder ${traitLabel(key)}`}
                  >
                    <span aria-hidden="true">⠿</span>
                  </button>
                  <span className="rank-number" aria-hidden="true">{index + 1}</span>
                  <span className="rank-label">{traitLabel(key)}</span>
                  <span className="rank-weight">{Math.round(100 * (weights.get(key) ?? 0))}%</span>
                </li>
              ))}
            </ol>
            <p className="reorder-status" aria-live="polite">{reorderStatus}</p>
          </div>
        ) : null}

        <button className="button-save" type="button" onClick={() => void handleSave()}>
          Save preferences
        </button>
        {status ? <p className="save-status" aria-live="polite">{status}</p> : null}
        <p className="prefs-footnote">You can update these anytime from Settings.</p>

        <div className="field danger-zone">
          <p className="section-label">Your data</p>
          <p className="prefs-hint">
            Your preferences and saved classes stay in this browser. PolyProf requests public rating data from
            PolyRatings, but does not send your preferences, favorites, or Student Center schedule data to anyone.
          </p>
          <button className="button-danger" type="button" onClick={() => void handleClear()}>
            Clear all my data
          </button>
        </div>
      </div>
    </div>
  );
}
