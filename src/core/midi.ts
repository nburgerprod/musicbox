import { type MidiData, type MidiEvent, parseMidi as readMidi, writeMidi } from "midi-file";
import { INSTRUMENTS } from "./instruments";
import { DEFAULT_BPM, ImportError, MAX_BEATS, MAX_NOTES } from "./parseJson";
import type { Song, Tempo, Track } from "./types";

export function parseMidi(bytes: Uint8Array, title: string): Song {
  let data: MidiData;
  try {
    data = readMidi(bytes);
  } catch {
    throw new ImportError(["This file couldn't be read as MIDI. It may be damaged, or a different kind of file."]);
  }
  const { ticksPerBeat, framesPerSecond, ticksPerFrame } = data.header;
  // Files timed in film frames have no beats; treat them as 120 BPM so real time is kept.
  const perBeat = ticksPerBeat || ((framesPerSecond ?? 0) * (ticksPerFrame ?? 0)) / 2;
  if (!perBeat) throw new ImportError(["This MIDI file has no usable timing information."]);

  const tempos: Tempo[] = [];
  const tracks: Track[] = [];
  let count = 0;

  data.tracks.forEach((events, ti) => {
    let tick = 0;
    let trackName = "";
    // One chunk can hold several channels, so split by channel to keep parts separable.
    const parts = new Map<number, Track>();
    const program = new Map<number, number>();
    const open = new Map<string, { tick: number; id: string }[]>();
    const close = (channel: number, pitch: number) => {
      const started = open.get(`${channel}:${pitch}`)?.shift();
      if (!started) return;
      let part = parts.get(channel);
      if (!part) {
        const drums = channel === 9;
        const instrument = drums ? "Drums" : program.has(channel) ? INSTRUMENTS[program.get(channel)!] : null;
        part = { id: `${ti}.${channel}`, name: "", instrument, channel: channel + 1, drums, notes: [] };
        parts.set(channel, part);
      }
      const start = started.tick / perBeat;
      if (start > MAX_BEATS) return;
      part.notes.push({ id: started.id, pitch, start, duration: Math.max((tick - started.tick) / perBeat, 0.05) });
      count++;
    };
    events.forEach((e, ei) => {
      tick += e.deltaTime;
      if (e.type === "trackName") trackName = e.text.replace(/\0/g, "").trim();
      else if (e.type === "setTempo" && ticksPerBeat && e.microsecondsPerBeat > 0)
        tempos.push({ beat: tick / perBeat, bpm: 60e6 / e.microsecondsPerBeat });
      else if (e.type === "programChange") program.set(e.channel, e.programNumber);
      else if (e.type === "noteOn" && e.velocity > 0) {
        const key = `${e.channel}:${e.noteNumber}`;
        const list = open.get(key) ?? [];
        list.push({ tick, id: `${ti}.${e.channel}:${ei}` });
        open.set(key, list);
      } else if (e.type === "noteOff" || e.type === "noteOn") close(e.channel, e.noteNumber);
    });
    // Notes never switched off end with the track.
    for (const [key, list] of open) {
      const [channel, pitch] = key.split(":").map(Number);
      while (list.length) close(channel, pitch);
    }
    for (const part of parts.values()) {
      part.name = trackName || part.instrument || `Track ${ti + 1}`;
      if (trackName && parts.size > 1) part.name += ` (channel ${part.channel})`;
      part.notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      tracks.push(part);
    }
  });

  if (!count) throw new ImportError(["This MIDI file has no notes in it."]);
  if (count > MAX_NOTES) throw new ImportError([`That's too many notes (${count}); the limit is ${MAX_NOTES}.`]);

  tempos.sort((a, b) => a.beat - b.beat);
  // Where several changes share a beat, the last one wins.
  const clean = tempos.filter((t, i) => tempos[i + 1]?.beat !== t.beat);
  const tempoKnown = clean.length > 0;
  if (clean[0]?.beat !== 0) clean.unshift({ beat: 0, bpm: ticksPerBeat && tempoKnown ? 120 : ticksPerBeat ? DEFAULT_BPM : 120 });
  return { title, tempos: clean, tempoKnown, tracks, warnings: [] };
}

const PPQ = 480;
const MUSIC_BOX = 10; // General MIDI program, counted from 0

export function toMidi(title: string, notes: { pitch: number; start: number; duration: number }[], tempos: Tempo[]): Uint8Array {
  type Timed = { tick: number; order: number; event: Record<string, unknown> };
  const encode = (list: Timed[]) => {
    list.sort((a, b) => a.tick - b.tick || a.order - b.order);
    let last = 0;
    const out = list.map(({ tick, event }) => {
      const deltaTime = tick - last;
      last = tick;
      return { deltaTime, ...event };
    });
    return [...out, { deltaTime: 0, meta: true, type: "endOfTrack" }] as unknown as MidiEvent[];
  };
  const ascii = title.replace(/[^\x20-\x7e]/g, "?");
  const head: Timed[] = [{ tick: 0, order: 0, event: { meta: true, type: "trackName", text: ascii } }];
  for (const t of tempos)
    head.push({
      tick: Math.round(t.beat * PPQ),
      order: 1,
      event: { meta: true, type: "setTempo", microsecondsPerBeat: Math.min(0xffffff, Math.round(60e6 / t.bpm)) },
    });

  const body: Timed[] = [
    { tick: 0, order: 0, event: { meta: true, type: "trackName", text: "Music box" } },
    { tick: 0, order: 1, event: { type: "programChange", channel: 0, programNumber: MUSIC_BOX } },
  ];
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const nextStart = new Map<number, number>();
  for (const n of sorted.reverse()) {
    const on = Math.round(n.start * PPQ);
    // End before the same note plays again, or players cut the second one short.
    const off = Math.max(on + 1, Math.min(on + Math.round(n.duration * PPQ), nextStart.get(n.pitch) ?? Infinity));
    nextStart.set(n.pitch, on);
    body.push({ tick: on, order: 3, event: { type: "noteOn", channel: 0, noteNumber: n.pitch, velocity: 90 } });
    body.push({ tick: off, order: 2, event: { type: "noteOff", channel: 0, noteNumber: n.pitch, velocity: 0 } });
  }
  return new Uint8Array(
    writeMidi({ header: { format: 1, numTracks: 2, ticksPerBeat: PPQ }, tracks: [encode(head), encode(body)] }),
  );
}
