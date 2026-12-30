/** Times are quarter-note beats from the start of the piece; pitches are MIDI numbers (C4 = 60). */
export interface Note {
  id: string;
  pitch: number;
  start: number;
  duration: number;
}

export interface Track {
  id: string;
  name: string;
  instrument: string | null;
  channel: number | null; // 1–16, as musicians count them
  drums: boolean;
  notes: Note[];
}

export interface Tempo {
  beat: number;
  bpm: number;
}

/** Imported material. Never modified: every change lives in a Doc. */
export interface Song {
  title: string;
  tempos: Tempo[]; // sorted, first entry at beat 0
  tempoKnown: boolean;
  tracks: Track[];
  warnings: string[];
}

export interface Profile {
  name: string;
  verified: boolean;
  /** Lane order: left to right, looking at the printed side with the feed arrow pointing up. */
  pitches: number[];
  stripWidth: number; // all lengths in mm
  laneSpacing: number;
  firstLane: number; // left edge to centre of first lane
  holeDiameter: number;
  gridSpacing: number; // solid lines across the strip; dashed lines fall halfway
  minRepeat: number;
}

/** Shifts are relative, so an edited note keeps its place in the tune if the key changes later. */
export interface Edit {
  shift?: number; // semitones
  move?: number; // beats
  omit?: boolean;
}

export type FeedMode = "beat" | "second";

/** Everything the user has decided about the arrangement. */
export interface Doc {
  include: string[]; // track ids
  range: { from: number; to: number } | null;
  transpose: number | "auto";
  fold: boolean;
  bpm: number;
  feedMode: FeedMode;
  feed: number | "auto"; // mm per beat or per second
  edits: Record<string, Edit>;
  added: Note[]; // pitch is stored before transposition, like imported notes
}

export type Status = "ok" | "folded" | "edited" | "added" | "missing" | "omitted";

export interface ArrangedNote extends Note {
  trackId: string;
  source: Note;
  status: Status;
}

export const ADDED = "added";
