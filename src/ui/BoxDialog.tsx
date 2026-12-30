import { useState } from "react";
import { layoutStrip, testCardHoles } from "../core/layout";
import { toPdf } from "../core/pdf";
import { pitchName } from "../core/pitch";
import { profileErrors, THIRTY_NOTE } from "../core/profiles";
import type { Profile } from "../core/types";
import { icons } from "../icons";
import { Dialog, download } from "./controls";

const SIZES = [
  ["stripWidth", "Card width"],
  ["laneSpacing", "Lane spacing"],
  ["firstLane", "Left edge to first lane"],
  ["holeDiameter", "Hole size"],
  ["gridSpacing", "Solid lines, top to bottom"],
  ["minRepeat", "Closest repeat that sounds"],
] as const;

export function BoxDialog({ profile, onSave, onClose }: { profile: Profile; onSave: (p: Profile) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(profile));
  const next: Profile = {
    name: draft.name.trim() || "My music box",
    verified: draft.verified,
    pitches: draft.pitches.split(/[\s,]+/).filter(Boolean).map(Number),
    ...(Object.fromEntries(SIZES.map(([k]) => [k, draft.sizes[k].trim() ? Number(draft.sizes[k]) : NaN])) as Record<(typeof SIZES)[number][0], number>),
  };
  const errors = profileErrors(next);

  const testCard = () => {
    const job = layoutStrip(testCardHoles(next), next, "a4", `Test card: ${next.name}`);
    download(toPdf(job.pages, "Music box test card"), "application/pdf", "music-box-test-card.pdf");
  };

  return (
    <Dialog title="Your music box" onClose={onClose}>
      <p>
        The note names and proportions match a photo of your card. The exact sizes still need checking against the real
        thing: print the test card at 100%, lay it over a blank card, then punch it and play it.
      </p>
      <button className="btn" disabled={errors.length > 0} onClick={testCard}>
        {icons.print} Download test card
      </button>
      <p className="hint">
        It plays every note from low to high, then six pairs of holes 5 to 10 mm apart. The closest pair where you hear
        both notes is your “closest repeat”.
      </p>

      <label className="field stacked">
        <span>Name</span>
        <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <div className="grid">
        {SIZES.map(([key, label]) => (
          <label className="field" key={key}>
            <span>{label}</span>
            <span className="input">
              <input
                type="number"
                step="0.1"
                min="0"
                value={draft.sizes[key]}
                onChange={(e) => setDraft({ ...draft, sizes: { ...draft.sizes, [key]: e.target.value } })}
              />
              <span className="unit">mm</span>
            </span>
          </label>
        ))}
      </div>
      <label className="field stacked">
        <span>Notes, left to right with the arrow pointing up (MIDI numbers)</span>
        <textarea rows={3} value={draft.pitches} onChange={(e) => setDraft({ ...draft, pitches: e.target.value })} />
      </label>
      {errors.length ? (
        <ul className="notice bad" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : (
        <p className="hint">
          {next.pitches.length} notes: {next.pitches.map(pitchName).join(" ")}
        </p>
      )}
      <label className="check">
        <input type="checkbox" checked={draft.verified} onChange={(e) => setDraft({ ...draft, verified: e.target.checked })} />
        I've checked these against my box
      </label>
      <footer>
        <button className="btn" onClick={() => setDraft(toDraft(THIRTY_NOTE))}>
          Reset to 30-note box
        </button>
        <button
          className="btn primary"
          disabled={errors.length > 0}
          onClick={() => {
            onSave(next);
            onClose();
          }}
        >
          {icons.check} Save
        </button>
      </footer>
    </Dialog>
  );
}

const toDraft = (p: Profile) => ({
  name: p.name,
  verified: p.verified,
  pitches: p.pitches.join(" "),
  sizes: Object.fromEntries(SIZES.map(([k]) => [k, String(p[k])])) as Record<(typeof SIZES)[number][0], string>,
});
