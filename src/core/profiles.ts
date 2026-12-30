import type { Profile } from "./types";

const chromatic = Array.from({ length: 21 }, (_, i) => 69 + i); // A4–F6

/**
 * Lane order, grid and margins agree with a photo of the family's own strip, taking the lanes to be
 * 2 mm apart. Absolute sizes, sounding octave, hole size and repeat distance still need checking.
 */
export const THIRTY_NOTE: Profile = {
  name: "30-note music box",
  verified: false,
  pitches: [53, 55, 60, 62, 64, 65, 67, ...chromatic, 91, 93],
  stripWidth: 70,
  laneSpacing: 2,
  firstLane: 6,
  holeDiameter: 2,
  gridSpacing: 8,
  minRepeat: 8,
};

export function profileErrors(p: Profile): string[] {
  const errors: string[] = [];
  if (!p.pitches.length) errors.push("List at least one note.");
  if (p.pitches.some((n) => !Number.isInteger(n) || n < 0 || n > 127))
    errors.push("Notes must be whole MIDI numbers from 0 to 127.");
  if (new Set(p.pitches).size !== p.pitches.length) errors.push("Each note can only be listed once.");
  const sizes: [string, number][] = [
    ["Card width", p.stripWidth],
    ["Lane spacing", p.laneSpacing],
    ["Edge to first lane", p.firstLane],
    ["Hole size", p.holeDiameter],
    ["Grid spacing", p.gridSpacing],
    ["Closest repeat", p.minRepeat],
  ];
  for (const [label, v] of sizes) if (!(Number.isFinite(v) && v > 0)) errors.push(`${label} must be more than 0.`);
  if (p.gridSpacing > 0 && p.gridSpacing < 1) errors.push("Grid spacing must be at least 1 mm.");
  if (!errors.length && p.firstLane + (p.pitches.length - 1) * p.laneSpacing >= p.stripWidth)
    errors.push("The lanes don't fit across the card: check the width, spacing and edge distance.");
  if (p.stripWidth > 180) errors.push("Cards wider than 180 mm don't fit on the page.");
  return errors;
}
