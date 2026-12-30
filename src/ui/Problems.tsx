import { type Arrangement, foldOctave, nearestLane } from "../core/arrange";
import { pitchName } from "../core/pitch";
import type { ArrangedNote, Profile } from "../core/types";
import { icons } from "../icons";
import { plural } from "./controls";

interface Props {
  arrangement: Arrangement;
  profile: Profile;
  onSelect: (id: string) => void;
  onMoveTo: (notes: ArrangedNote[], pitch: number) => void;
  onOmit: (notes: ArrangedNote[]) => void;
  onFeed: (feed: number) => void;
  onFold: () => void;
  unit: string; // what card feed is measured against
}

const SHOWN = 12;

export function Problems({ arrangement: a, profile, onSelect, onMoveTo, onOmit, onFeed, onFold, unit }: Props) {
  const lanes = new Set(profile.pitches);
  const missing = Map.groupBy(
    a.notes.filter((n) => n.status === "missing"),
    (n) => n.pitch,
  );
  const { repeats, duplicates } = a.conflicts;
  if (!a.total) return <p className="hint">No notes chosen yet. Tick a track to put it on the card.</p>;

  const groups = [...missing].sort(([p], [q]) => q - p);
  return (
    <div className="problems">
      {!missing.size && !repeats.length && (
        <p className="notice good">
          {icons.check} Every note will play. Have a listen, then print your card.
        </p>
      )}

      {missing.size > 0 && (
        <section>
          <h3>
            {icons.warn} {plural(a.total - a.playable, "note")} your box doesn't have
          </h3>
          <p className="hint">These won't be on the card until you choose what to do with them.</p>
          {groups.some(([p]) => foldOctave(p, lanes) !== null) && (
            <button className="btn primary" onClick={onFold}>
              Move them all to the nearest octave
            </button>
          )}
          <ul>
            {groups.map(([pitch, notes]) => {
              const octave = foldOctave(pitch, lanes);
              const near = nearestLane(pitch, profile);
              return (
                <li key={pitch}>
                  <button className="link" onClick={() => onSelect(notes[0].id)}>
                    {pitchName(pitch)}, {plural(notes.length, "note")}
                  </button>
                  <span className="fixes">
                    {octave !== null && (
                      <button className="btn small" onClick={() => onMoveTo(notes, octave)}>
                        Same note, {pitchName(octave)}
                      </button>
                    )}
                    <button className="btn small" onClick={() => onMoveTo(notes, near)}>
                      Closest, {pitchName(near)}
                    </button>
                    <button className="btn small" onClick={() => onOmit(notes)}>
                      Leave out
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {repeats.length > 0 && (
        <section>
          <h3>
            {icons.warn} {plural(repeats.length, "repeat")} too close together
          </h3>
          <p className="hint">
            The same note needs about {profile.minRepeat} mm between holes to sound again. Spreading the card out
            helps, but you'll turn the handle for longer.
          </p>
          <span className="fixes">
            {a.betterFeed && (
              <button className="btn primary" onClick={() => onFeed(a.betterFeed!.feed)}>
                Use {a.betterFeed.feed} mm per {unit}{a.betterFeed.repeats ? `, leaving ${a.betterFeed.repeats}` : ""}
              </button>
            )}
            <button className="btn" onClick={() => onOmit(repeats.map((r) => r.note))}>
              Leave out all {repeats.length}
            </button>
          </span>
          <ul>
            {repeats.slice(0, SHOWN).map(({ note, gap }) => (
              <li key={note.id}>
                <button className="link" onClick={() => onSelect(note.id)}>
                  {pitchName(note.pitch)} at beat {+note.start.toFixed(2)}, {gap.toFixed(1)} mm gap
                </button>
                <span className="fixes">
                  <button className="btn small" onClick={() => onOmit([note])}>
                    Leave out
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {repeats.length > SHOWN && <p className="hint">…and {repeats.length - SHOWN} more.</p>}
        </section>
      )}

      {duplicates.length > 0 && (
        <p className="hint">
          {plural(duplicates.length, "note")} landed on top of another and will share its hole. Nothing to fix.
        </p>
      )}
    </div>
  );
}
