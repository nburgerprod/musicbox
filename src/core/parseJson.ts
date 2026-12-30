import type { Note, Song, Track } from "./types";

export class ImportError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join("\n"));
  }
}

export const MAX_NOTES = 50_000;
export const MAX_BEATS = 100_000;
export const DEFAULT_BPM = 100;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const show = (v: unknown) => (v === undefined ? "missing" : JSON.stringify(v).slice(0, 40));

export function parseJson(text: string, title = "Transcribed tune"): Song {
  // AIs often wrap their answer in a Markdown fence despite being asked not to.
  const body = text.trim().replace(/^```\w*\s*/, "").replace(/\s*```$/, "");
  if (!body) throw new ImportError(["There's nothing to import yet. Paste the AI's whole answer."]);
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch (e) {
    throw new ImportError([
      `This isn't valid JSON, so it may have been cut short. Copy the AI's whole answer, from the first { to the last }. (${(e as Error).message})`,
    ]);
  }
  if (!isObject(data)) throw new ImportError(["Expected a JSON object starting with {."]);

  const problems: string[] = [];
  if (data.version !== 1) problems.push(`version must be 1 (found ${show(data.version)}).`);
  const tempo = data.tempo ?? null;
  if (tempo !== null && !(isNumber(tempo) && tempo > 0))
    problems.push(`tempo must be a number above 0, or null (found ${show(tempo)}).`);

  const warnings = data.warnings ?? [];
  if (!Array.isArray(warnings) || warnings.some((w) => typeof w !== "string"))
    problems.push("warnings must be a list of text messages.");

  const tracks: Track[] = [];
  let count = 0;
  if (!Array.isArray(data.tracks)) problems.push("tracks must be a list.");
  else
    data.tracks.forEach((t: unknown, ti) => {
      const where = `Track ${ti + 1}`;
      if (!isObject(t) || !Array.isArray(t.notes)) {
        problems.push(`${where} needs a list of notes.`);
        return;
      }
      if (t.name !== undefined && typeof t.name !== "string") problems.push(`${where}: name must be text.`);
      const notes: Note[] = [];
      t.notes.forEach((n: unknown, ni) => {
        const at = `${where}, note ${ni + 1}`;
        if (!isObject(n)) {
          problems.push(`${at} must be an object with pitch, start and duration.`);
          return;
        }
        const { pitch, start, duration } = n;
        const okPitch = isNumber(pitch) && Number.isInteger(pitch) && pitch >= 0 && pitch <= 127;
        const okStart = isNumber(start) && start >= 0 && start <= MAX_BEATS;
        const okDuration = isNumber(duration) && duration > 0 && duration <= MAX_BEATS;
        if (!okPitch) problems.push(`${at}: pitch must be a whole number from 0 to 127 (found ${show(pitch)}).`);
        if (!okStart) problems.push(`${at}: start must be 0 or more beats (found ${show(start)}).`);
        if (!okDuration) problems.push(`${at}: duration must be above 0 beats (found ${show(duration)}).`);
        if (okPitch && okStart && okDuration) notes.push({ id: `${ti}:${ni}`, pitch, start, duration });
      });
      count += notes.length;
      notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      const name = typeof t.name === "string" && t.name.trim() ? t.name.trim() : where;
      tracks.push({ id: String(ti), name, instrument: null, channel: null, drums: false, notes });
    });

  if (!problems.length && !count) problems.push("No notes were found in this transcription.");
  if (count > MAX_NOTES) problems.push(`That's too many notes (${count}); the limit is ${MAX_NOTES}.`);
  if (problems.length) throw new ImportError(problems);

  return {
    title,
    tempos: [{ beat: 0, bpm: (tempo as number | null) ?? DEFAULT_BPM }],
    tempoKnown: tempo !== null,
    tracks: tracks.filter((t) => t.notes.length),
    warnings: warnings as string[],
  };
}
