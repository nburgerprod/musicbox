// Turns the untouched song plus the user's decisions into notes for the music box.
import { beatToSec, cardTempos } from "./time";
import { ADDED, type ArrangedNote, type Doc, type Note, type Profile, type Song, type Status } from "./types";

export interface Fit {
  transpose: number;
  playable: number;
  total: number;
}

const MAX_SHIFT = 36;

/** Every shift worth considering, best first: most notes playable, then the smallest move. */
export function rankTranspositions(pitches: number[], profile: Profile): Fit[] {
  const counts = new Map<number, number>();
  for (const p of pitches) counts.set(p, (counts.get(p) ?? 0) + 1);
  const lanes = new Set(profile.pitches);
  const fits: Fit[] = [];
  for (let t = -MAX_SHIFT; t <= MAX_SHIFT; t++) {
    let playable = 0;
    for (const [p, n] of counts) if (lanes.has(p + t)) playable += n;
    fits.push({ transpose: t, playable, total: pitches.length });
  }
  return fits.sort(
    (a, b) => b.playable - a.playable || Math.abs(a.transpose) - Math.abs(b.transpose) || b.transpose - a.transpose,
  );
}

/** The same note name in the closest octave the box has, or null. */
export function foldOctave(pitch: number, lanes: Set<number>): number | null {
  for (let d = 12; d <= 120; d += 12) {
    if (lanes.has(pitch + d)) return pitch + d;
    if (lanes.has(pitch - d)) return pitch - d;
  }
  return null;
}

export const nearestLane = (pitch: number, profile: Profile): number =>
  profile.pitches.reduce((best, p) => (Math.abs(p - pitch) < Math.abs(best - pitch) ? p : best));

const inRange = (start: number, range: Doc["range"]) => !range || (start >= range.from && start < range.to);

export function includedNotes(song: Song, doc: Doc): (Note & { trackId: string })[] {
  return song.tracks
    .filter((t) => doc.include.includes(t.id))
    .flatMap((t) => t.notes.filter((n) => inRange(n.start, doc.range)).map((n) => ({ ...n, trackId: t.id })));
}

export interface Conflicts {
  repeats: { note: ArrangedNote; previous: ArrangedNote; gap: number }[]; // gap in mm
  duplicates: ArrangedNote[]; // share a hole with another note: harmless
}

/**
 * `position` gives a note's place along the card before scaling by `feed`. Each hole is measured from
 * the last one that sounds, so leaving out the reported notes clears every conflict.
 */
export function findConflicts(
  notes: ArrangedNote[],
  position: (beat: number) => number,
  feed: number,
  minRepeat: number,
): Conflicts {
  const result: Conflicts = { repeats: [], duplicates: [] };
  const last = new Map<number, ArrangedNote>();
  for (const note of notes) {
    const previous = last.get(note.pitch);
    if (previous) {
      const gap = (position(note.start) - position(previous.start)) * feed;
      if (gap < 0.05) {
        result.duplicates.push(note);
        continue;
      }
      if (gap < minRepeat - 1e-6) {
        result.repeats.push({ note, previous, gap });
        continue;
      }
    }
    last.set(note.pitch, note);
  }
  return result;
}

const MIN_FEED = 8;
export const AUTO_MAX_FEED = 16;
export const MAX_SUGGESTED_FEED = 32;

/** Smallest feed with the fewest repeat conflicts. Multiples of 4 mm keep beats on the card's grid. */
export function suggestFeed(
  notes: ArrangedNote[],
  position: (beat: number) => number,
  minRepeat: number,
  max: number,
): { feed: number; repeats: number } {
  let best = { feed: MIN_FEED, repeats: Infinity };
  for (let feed = MIN_FEED; feed <= max && best.repeats > 0; feed += 4) {
    const repeats = findConflicts(notes, position, feed, minRepeat).repeats.length;
    if (repeats < best.repeats) best = { feed, repeats };
  }
  return best;
}

export interface Arrangement {
  fits: Fit[];
  transpose: number;
  feed: number;
  notes: ArrangedNote[]; // everything, including missing and omitted
  /** One entry per hole to punch, in playing order. */
  holes: ArrangedNote[];
  conflicts: Conflicts;
  betterFeed: { feed: number; repeats: number } | null;
  total: number; // notes the user wants to hear
  playable: number;
  position: (beat: number) => number;
}

export function arrange(song: Song, doc: Doc, profile: Profile): Arrangement {
  const lanes = new Set(profile.pitches);
  const source = includedNotes(song, doc);
  const fits = rankTranspositions(source.map((n) => n.pitch), profile);
  const transpose = doc.transpose === "auto" ? fits[0].transpose : doc.transpose;

  const convert = (n: Note, trackId: string): ArrangedNote => {
    const edit = doc.edits[n.id] ?? {};
    let pitch = n.pitch + transpose + (edit.shift ?? 0);
    let status: Status = trackId === ADDED ? "added" : edit.shift || edit.move ? "edited" : "ok";
    if (!lanes.has(pitch)) {
      const folded = doc.fold ? foldOctave(pitch, lanes) : null;
      if (folded === null) status = "missing";
      else {
        pitch = folded;
        if (status === "ok") status = "folded";
      }
    }
    if (edit.omit) status = "omitted";
    return { id: n.id, trackId, source: n, pitch, start: Math.max(0, n.start + (edit.move ?? 0)), duration: n.duration, status };
  };

  const notes = [
    ...source.map((n) => convert(n, n.trackId)),
    ...doc.added.filter((n) => inRange(n.start, doc.range)).map((n) => convert(n, ADDED)),
  ].sort((a, b) => a.start - b.start || a.pitch - b.pitch);

  const wanted = notes.filter((n) => n.status !== "omitted");
  const playable = wanted.filter((n) => n.status !== "missing");
  const tempos = cardTempos(song, doc);
  const position = doc.feedMode === "beat" ? (b: number) => b : (b: number) => beatToSec(tempos, b);
  const feed =
    doc.feed === "auto" ? suggestFeed(playable, position, profile.minRepeat, AUTO_MAX_FEED).feed : doc.feed;
  const conflicts = findConflicts(playable, position, feed, profile.minRepeat);
  const better = suggestFeed(playable, position, profile.minRepeat, MAX_SUGGESTED_FEED);
  const duplicates = new Set(conflicts.duplicates);
  return {
    fits,
    transpose,
    feed,
    notes,
    holes: playable.filter((n) => !duplicates.has(n)),
    conflicts,
    betterFeed: better.feed > feed && better.repeats < conflicts.repeats.length ? better : null,
    total: wanted.length,
    playable: playable.length,
    position,
  };
}

export function newDoc(song: Song): Doc {
  const tuned = song.tracks.filter((t) => !t.drums);
  return {
    include: (tuned.length ? tuned : song.tracks).map((t) => t.id),
    range: null,
    transpose: "auto",
    fold: false,
    bpm: Math.round(song.tempos[0].bpm),
    feedMode: "beat",
    feed: "auto",
    edits: {},
    added: [],
  };
}
