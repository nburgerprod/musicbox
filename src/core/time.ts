import type { Doc, Song, Tempo } from "./types";

/** The song's tempo changes, scaled so that it starts at `bpm`. */
export function scaledTempos(song: Song, bpm: number): Tempo[] {
  const scale = bpm / song.tempos[0].bpm;
  return song.tempos.map((t) => ({ beat: t.beat, bpm: t.bpm * scale }));
}

/**
 * Tempo of the converted card at a steady crank. Feeding by the beat spaces beats evenly, so tempo
 * changes disappear; feeding by the second stretches the card to keep them.
 */
export const cardTempos = (song: Song, doc: Doc): Tempo[] =>
  doc.feedMode === "beat" ? [{ beat: 0, bpm: doc.bpm }] : scaledTempos(song, doc.bpm);

export function beatToSec(tempos: Tempo[], beat: number): number {
  let sec = 0;
  for (let i = 0; i < tempos.length; i++) {
    const end = tempos[i + 1]?.beat ?? Infinity;
    sec += ((Math.min(beat, end) - tempos[i].beat) * 60) / tempos[i].bpm;
    if (beat <= end) break;
  }
  return sec;
}

export function secToBeat(tempos: Tempo[], sec: number): number {
  for (let i = 0; ; i++) {
    const next = tempos[i + 1];
    const beat = tempos[i].beat + (sec * tempos[i].bpm) / 60;
    if (!next || beat <= next.beat) return beat;
    sec -= ((next.beat - tempos[i].beat) * 60) / tempos[i].bpm;
  }
}
