import { writeMidi } from "midi-file";
import { describe, expect, it } from "vitest";
import { arrange, foldOctave, newDoc, rankTranspositions } from "../src/core/arrange";
import { EXAMPLE } from "../src/core/example";
import { parseMidi, toMidi } from "../src/core/midi";
import { ImportError, parseJson } from "../src/core/parseJson";
import { profileErrors, THIRTY_NOTE } from "../src/core/profiles";
import { INSTRUMENTS } from "../src/core/instruments";
import { beatToSec, secToBeat } from "../src/core/time";
import type { Doc, Song } from "../src/core/types";

const song = (notes: [number, number][], extra: Partial<Song> = {}): Song => ({
  title: "t",
  tempos: [{ beat: 0, bpm: 120 }],
  tempoKnown: true,
  warnings: [],
  tracks: [{ id: "a", name: "a", instrument: null, channel: null, drums: false, notes: notes.map(([pitch, start], i) => ({ id: `a${i}`, pitch, start, duration: 1 })) }],
  ...extra,
});
const run = (s: Song, change: Partial<Doc> = {}) => arrange(s, { ...newDoc(s), transpose: 0, feed: 8, ...change }, THIRTY_NOTE);
const problems = (text: string) => {
  try {
    parseJson(text);
  } catch (e) {
    return (e as ImportError).problems.join("\n");
  }
  return "";
};
const json = (note: object, top: object = {}) =>
  JSON.stringify({ version: 1, tempo: null, tracks: [{ name: "M", notes: [note] }], warnings: [], ...top });

describe("profile", () => {
  it("matches the note names printed on the family's card", () => {
    const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    expect(THIRTY_NOTE.pitches.map((p) => names[p % 12]).join(" ")).toBe(
      "F G C D E F G A A# B C C# D D# E F F# G G# A A# B C C# D D# E F G A",
    );
    expect(profileErrors(THIRTY_NOTE)).toEqual([]);
  });
  it("rejects lanes that overflow the card", () => {
    expect(profileErrors({ ...THIRTY_NOTE, stripWidth: 50 })).toHaveLength(1);
  });
  it("has 128 instruments", () => expect(INSTRUMENTS).toHaveLength(128));
});

describe("JSON import", () => {
  it("accepts fractional beats, null tempo, warnings and code fences", () => {
    const s = parseJson("```json\n" + json({ pitch: 60, start: 1.5, duration: 0.25 }, { warnings: ["bar 3 blurred"] }) + "\n```");
    expect(s.tracks[0].notes[0]).toMatchObject({ pitch: 60, start: 1.5, duration: 0.25 });
    expect(s).toMatchObject({ tempoKnown: false, tempos: [{ beat: 0, bpm: 100 }], warnings: ["bar 3 blurred"] });
  });
  it("names the exact problem", () => {
    expect(problems("{")).toMatch(/valid JSON/);
    expect(problems("")).toMatch(/nothing to import/);
    expect(problems(json({ pitch: 200, start: -1, duration: 0 }))).toMatch(/note 1: pitch[^]*start[^]*duration/);
    expect(problems(json({ pitch: 60.5, start: 0, duration: 1 }))).toMatch(/whole number/);
    expect(problems(json({ pitch: 60, start: 0, duration: 1 }, { version: 2 }))).toMatch(/version/);
    expect(problems(json({ pitch: 60, start: 0, duration: 1 }, { tempo: 0 }))).toMatch(/tempo/);
    expect(problems(json({ pitch: 60, start: 0, duration: 1 }, { tracks: [] }))).toMatch(/No notes/);
    expect(problems(json({ pitch: 60, start: 0, duration: 1 }, { warnings: [1] }))).toMatch(/warnings/);
  });
});

describe("MIDI", () => {
  const tempo = (deltaTime: number, bpm: number) => ({ deltaTime, meta: true, type: "setTempo", microsecondsPerBeat: 60e6 / bpm });
  const on = (deltaTime: number, channel: number, noteNumber: number, velocity = 80) => ({ deltaTime, type: "noteOn", channel, noteNumber, velocity });
  const end = { deltaTime: 0, meta: true, type: "endOfTrack" };
  const file = (...tracks: object[][]) =>
    new Uint8Array(writeMidi({ header: { format: 1, numTracks: tracks.length, ticksPerBeat: 96 }, tracks: tracks as never }));

  it("splits channels, reads tempo changes and names drums", () => {
    const s = parseMidi(
      file(
        [tempo(0, 120), tempo(192, 60), end],
        [on(0, 0, 60), on(0, 9, 36), on(96, 0, 60, 0), on(0, 9, 36, 0), on(48, 0, 62), on(48, 0, 62, 0), end],
      ),
      "x",
    );
    expect(s.tempos).toEqual([{ beat: 0, bpm: 120 }, { beat: 2, bpm: 60 }]);
    expect(s.tracks.map((t) => [t.channel, t.drums, t.notes.length])).toEqual([[1, false, 2], [10, true, 1]]);
    expect(s.tracks[0].notes[1]).toMatchObject({ pitch: 62, start: 1.5, duration: 0.5 });
    expect(newDoc(s).include).toEqual(["1.0"]);
  });
  it("rejects junk and empty files", () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3]), "x")).toThrow(ImportError);
    expect(() => parseMidi(file([end]), "x")).toThrow(/no notes/);
  });
  it("survives export and re-import, cutting notes short before a repeat", () => {
    const s = parseMidi(toMidi("Tést", [{ pitch: 70, start: 0.5, duration: 4 }, { pitch: 70, start: 1.5, duration: 1 }], [{ beat: 0, bpm: 90 }]), "x");
    expect(s.tempos[0].bpm).toBeCloseTo(90, 2);
    expect(s.tracks[0].notes.map((n) => [n.pitch, n.start, n.duration])).toEqual([[70, 0.5, 1], [70, 1.5, 1]]);
    expect(s.tracks[0].instrument).toBe("Music box");
  });
  it("converts beats and seconds across tempo changes", () => {
    const t = [{ beat: 0, bpm: 120 }, { beat: 2, bpm: 60 }];
    expect(beatToSec(t, 3)).toBe(2);
    expect(secToBeat(t, 2)).toBe(3);
  });
});

describe("fitting", () => {
  it("respects gaps in the scale and prefers the smaller move", () => {
    expect(rankTranspositions([53, 54], THIRTY_NOTE)[0]).toMatchObject({ playable: 2, transpose: 11 });
    expect(rankTranspositions([72, 74], THIRTY_NOTE)[0].transpose).toBe(0);
  });
  it("copes with nothing selected", () => {
    const a = run(EXAMPLE, { include: [], transpose: "auto" });
    expect(a).toMatchObject({ total: 0, playable: 0, transpose: 0, holes: [] });
  });
  it("folds to the nearest octave", () => {
    const lanes = new Set(THIRTY_NOTE.pitches);
    expect(foldOctave(54, lanes)).toBe(78);
    expect(foldOctave(100, lanes)).toBe(88);
  });
  it("flags changes and leaves the song alone", () => {
    const s = song([[54, 0], [72, 1], [74, 2], [76, 3]]);
    const before = structuredClone(s);
    const a = run(s, { fold: true, edits: { a1: { shift: 1 }, a2: { omit: true } }, added: [{ id: "x", pitch: 80, start: 5, duration: 1 }] });
    expect(a.notes.map((n) => [n.pitch, n.status])).toEqual([[78, "folded"], [73, "edited"], [74, "omitted"], [76, "ok"], [80, "added"]]);
    expect(run(s).notes[0].status).toBe("missing");
    expect(s).toEqual(before);
  });
  it("applies the time range", () => {
    expect(run(song([[72, 0], [74, 1], [76, 2]]), { range: { from: 1, to: 2 } }).notes.map((n) => n.pitch)).toEqual([74]);
  });
});

describe("conflicts", () => {
  it("measures repeats in mm: at the limit is fine, under it is not", () => {
    expect(run(song([[72, 0], [72, 1]])).conflicts.repeats).toHaveLength(0);
    expect(run(song([[72, 0], [72, 0.99]])).conflicts.repeats).toHaveLength(1);
    expect(run(song([[72, 0], [72, 0.5], [72, 1]])).conflicts.repeats).toHaveLength(1);
    expect(run(song([[72, 0], [74, 0.1]])).conflicts.repeats).toHaveLength(0);
  });
  it("merges notes sharing a hole", () => {
    const a = run(song([[72, 0], [72, 0]]));
    expect([a.conflicts.duplicates.length, a.holes.length]).toEqual([1, 1]);
  });
  it("chooses a feed that clears conflicts", () => {
    expect(run(song([[72, 0], [72, 0.5]]), { feed: "auto" }).feed).toBe(16);
    expect(run(song([[72, 0], [72, 0.25]]), { feed: 8 }).betterFeed).toEqual({ feed: 32, repeats: 0 });
  });
  it("keeps tempo changes when feeding by the second", () => {
    const s = song([[72, 0], [74, 1], [76, 2]], { tempos: [{ beat: 0, bpm: 120 }, { beat: 1, bpm: 60 }] });
    const a = run(s, { feedMode: "second" });
    expect(a.notes.map((n) => a.position(n.start))).toEqual([0, 0.5, 1.5]);
  });
});
