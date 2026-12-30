// A short original tune, written for this app, with a few notes the 30-note box can't play.
import type { Note, Song } from "./types";

const part = (id: string, notes: [pitch: number, start: number, duration: number][]): Note[] =>
  notes.map(([pitch, start, duration], i) => ({ id: `${id}:${i}`, pitch, start, duration }));

export const EXAMPLE: Song = {
  title: "Windowsill Waltz (example)",
  tempos: [{ beat: 0, bpm: 96 }],
  tempoKnown: true,
  warnings: [],
  tracks: [
    {
      id: "melody",
      name: "Melody",
      instrument: null,
      channel: null,
      drums: false,
      notes: part("melody", [
        [76, 0, 1.5], [79, 1.5, 0.5], [77, 2, 1], [74, 3, 2], [72, 5, 1],
        [71, 6, 1.5], [74, 7.5, 0.5], [79, 8, 1], [76, 9, 3],
        [81, 12, 1.5], [79, 13.5, 0.5], [77, 14, 1], [76, 15, 1], [77, 16, 0.5], [79, 16.5, 0.5], [74, 17, 1],
        [72, 18, 1], [74, 19, 1], [71, 20, 1], [72, 21, 3],
      ]),
    },
    {
      id: "left",
      name: "Left hand",
      instrument: null,
      channel: null,
      drums: false,
      notes: part("left", [
        [48, 0, 1], [55, 1, 1], [64, 2, 1], [50, 3, 1], [57, 4, 1], [65, 5, 1],
        [55, 6, 1], [59, 7, 1], [65, 8, 1], [48, 9, 1], [55, 10, 1], [64, 11, 1],
        [41, 12, 1], [57, 13, 1], [60, 14, 1], [48, 15, 1], [55, 16, 1], [64, 17, 1],
        [55, 18, 1], [59, 19, 1], [65, 20, 1], [36, 21, 3], [55, 22, 2], [64, 23, 1],
      ]),
    },
  ],
};
