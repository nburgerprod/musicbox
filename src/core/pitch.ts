const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const pitchClass = (p: number) => NAMES[((p % 12) + 12) % 12];
export const pitchName = (p: number) => `${pitchClass(p)}${Math.floor(p / 12) - 1}`;
