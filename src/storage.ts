// Work in progress stays on this device, in localStorage.
import { profileErrors, THIRTY_NOTE } from "./core/profiles";
import type { Doc, Profile, Song } from "./core/types";

const WORK = "musicbox.work.v1";
const PROFILE = "musicbox.profile.v1";

export interface Work {
  song: Song;
  doc: Doc;
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses, e.g. storage is full or turned off. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadWork = (): Work | null => {
  const work = read<Work>(WORK);
  return work?.song?.tracks && work.doc?.include ? work : null;
};
export const saveWork = (work: Work) => write(WORK, work);

export function loadProfile(): Profile {
  const saved = read<Profile>(PROFILE);
  return saved && Array.isArray(saved.pitches) && !profileErrors(saved).length ? saved : THIRTY_NOTE;
}
export const saveProfile = (profile: Profile) => write(PROFILE, profile);
