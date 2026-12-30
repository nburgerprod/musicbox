// Lays holes out on printable pages. Everything is in mm from the page's top-left corner.
// Strips run down the page exactly like the real card: feed arrow up, first lane on the left.
import type { Arrangement } from "./arrange";
import { pitchClass, pitchName } from "./pitch";
import type { Profile } from "./types";

export type Shape =
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; w: number; grey?: number; dash?: [number, number] }
  | { k: "hole"; x: number; y: number; r: number }
  | { k: "text"; x: number; y: number; size: number; s: string; anchor?: "start" | "middle"; grey?: number }
  | { k: "poly"; pts: [number, number][] };

export interface Page {
  width: number;
  height: number;
  shapes: Shape[];
}

export interface Hole {
  lane: number;
  at: number; // distance from the first grid line
  note?: string; // small remark printed beside the hole
}

export interface PrintJob {
  pages: Page[];
  length: number;
  pieces: number;
  tightJoins: number; // joins that had to run close to a hole
}

export type Paper = "a4" | "letter";
const PAPER: Record<Paper, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4] };

const MARGIN = 10;
const HEADER = 12;
const FOOTER = 12;
const GAP = 6; // between strips side by side
const RULER = 14; // column kept free for the upright ruler
const LEADER = 35; // blank lead-in carrying the arrow and note names
const SLANT = 16; // how far the angled corner is cut back
const TAIL = 25;
const JOIN_CLEARANCE = 1.5; // wanted between a hole's edge and a join
const MIN_CLEARANCE = 0.5; // anything less is reported

export function cardHoles(a: Arrangement, profile: Profile): Hole[] {
  if (!a.holes.length) return [];
  const lane = new Map(profile.pitches.map((p, i) => [p, i]));
  // Drop leading silence, in whole units so beats still line up with the grid.
  const origin = Math.floor(a.position(a.holes[0].start) + 1e-6);
  return a.holes.map((n) => ({
    lane: lane.get(n.pitch)!,
    at: profile.gridSpacing + (a.position(n.start) - origin) * a.feed,
  }));
}

/** Every lane in turn, then pairs of holes at growing distances to find the closest working repeat. */
export function testCardHoles(profile: Profile): Hole[] {
  const holes: Hole[] = profile.pitches.map((p, lane) => ({ lane, at: profile.gridSpacing * (1 + lane / 2), note: pitchName(p) }));
  let at = profile.gridSpacing * (3 + profile.pitches.length / 2);
  for (let gap = 5; gap <= 10; gap++) {
    const lane = Math.min(profile.pitches.length - 1, Math.floor(profile.pitches.length / 3) + gap - 5);
    holes.push({ lane, at, note: `${gap}mm` }, { lane, at: at + gap });
    at += gap + 12;
  }
  return holes;
}

export function layoutStrip(holes: Hole[], profile: Profile, paper: Paper, title: string): PrintJob {
  const [width, height] = PAPER[paper];
  const usable = height - 2 * MARGIN - HEADER - FOOTER;
  const columns = Math.max(1, Math.floor((width - 2 * MARGIN - RULER + GAP) / (profile.stripWidth + GAP)));
  const radius = profile.holeDiameter / 2;
  const along = holes.map((h) => ({ ...h, at: h.at + LEADER }));
  const length = along.reduce((m, h) => Math.max(m, h.at), LEADER) + TAIL;

  const cuts = [0];
  let tightJoins = 0;
  while (length - cuts[cuts.length - 1] > usable) {
    // Latest cut with the most room around it, within the last third of the page.
    const limit = cuts[cuts.length - 1] + usable;
    const reach = radius + JOIN_CLEARANCE;
    const near = along.filter((h) => h.at > (limit * 3 - usable) / 3 - reach && h.at < limit + reach);
    const clearance = (c: number) => near.reduce((m, h) => Math.min(m, Math.abs(h.at - c) - radius), JOIN_CLEARANCE);
    let cut = limit;
    let room = clearance(limit);
    for (let c = limit - 0.5; c > limit - usable / 3 && room < JOIN_CLEARANCE; c -= 0.5) {
      const r = clearance(c);
      if (r > room + 1e-6) [cut, room] = [c, r];
    }
    if (room < MIN_CLEARANCE) tightJoins++;
    cuts.push(cut);
  }
  cuts.push(length);
  const pieces = cuts.length - 1;

  const pages: Page[] = Array.from({ length: Math.ceil(pieces / columns) }, (_, i) => ({
    width,
    height,
    shapes: furniture(width, height, title, i + 1, Math.ceil(pieces / columns)),
  }));
  for (let i = 0; i < pieces; i++) {
    const x = MARGIN + (i % columns) * (profile.stripWidth + GAP);
    pages[Math.floor(i / columns)].shapes.push(
      ...piece(x, MARGIN + HEADER, i, pieces, cuts[i], cuts[i + 1], along, profile),
    );
  }
  return { pages, length, pieces, tightJoins };
}

function furniture(width: number, height: number, title: string, page: number, pages: number): Shape[] {
  const shapes: Shape[] = [
    { k: "text", x: MARGIN, y: MARGIN + 3, size: 4, s: title.length > 60 ? `${title.slice(0, 57)}...` : title },
    {
      k: "text",
      x: MARGIN,
      y: MARGIN + 7,
      size: 2.8,
      grey: 0.35,
      s: `Page ${page} of ${pages}. Print at 100% ("actual size"). Both rulers must measure exactly 100 mm.`,
    },
  ];
  const y = height - MARGIN - 5;
  const x = width - MARGIN;
  const top = MARGIN + HEADER;
  shapes.push({ k: "line", x1: MARGIN, y1: y, x2: MARGIN + 100, y2: y, w: 0.2 });
  shapes.push({ k: "line", x1: x, y1: top, x2: x, y2: top + 100, w: 0.2 });
  for (let mm = 0; mm <= 100; mm += 5) {
    const tick = mm % 10 ? 1.5 : 3;
    shapes.push({ k: "line", x1: MARGIN + mm, y1: y, x2: MARGIN + mm, y2: y - tick, w: 0.2 });
    shapes.push({ k: "line", x1: x, y1: top + mm, x2: x - tick, y2: top + mm, w: 0.2 });
    if (mm % 50 === 0) {
      shapes.push({ k: "text", x: MARGIN + mm, y: y + 3.2, size: 2.6, s: String(mm), anchor: "middle" });
      shapes.push({ k: "text", x: x - 8.5, y: top + mm + 1, size: 2.6, s: String(mm) });
    }
  }
  shapes.push({ k: "text", x: MARGIN + 104, y, size: 2.6, s: "100 mm check ruler" });
  return shapes;
}

function piece(
  x0: number,
  y0: number,
  index: number,
  pieces: number,
  from: number,
  to: number,
  holes: Hole[],
  profile: Profile,
): Shape[] {
  const shapes: Shape[] = [];
  const W = profile.stripWidth;
  const Y = (s: number) => y0 + s - from;
  const laneX = (i: number) => x0 + profile.firstLane + i * profile.laneSpacing;
  const lanes = profile.pitches.length;
  const bottom = Y(to);
  const line = (x1: number, y1: number, x2: number, y2: number, w: number, extra: { grey?: number; dash?: [number, number] } = {}) =>
    shapes.push({ k: "line", x1, y1, x2, y2, w, ...extra });

  // Outline to cut along.
  if (index === 0) {
    line(x0, y0 + SLANT, x0 + W * 0.78, y0, 0.25);
    line(x0 + W * 0.78, y0, x0 + W, y0, 0.25);
  } else line(x0, y0, x0 + W, y0, 0.25);
  line(x0, index === 0 ? y0 + SLANT : y0, x0, bottom, 0.25);
  line(x0 + W, y0, x0 + W, bottom, 0.25);
  line(x0, bottom, x0 + W, bottom, 0.25);

  // Grid, with a heavier lane every six as on the shop-bought card.
  const gridFrom = Math.max(from, LEADER);
  const right = laneX(lanes - 1);
  for (let i = 0; i < lanes; i++) line(laneX(i), Y(gridFrom), laneX(i), bottom, i % 6 === 5 ? 0.35 : 0.1, { grey: 0.45 });
  const half = profile.gridSpacing / 2;
  for (let n = Math.ceil((gridFrom - LEADER) / half - 1e-6); LEADER + n * half <= to + 1e-6; n++)
    line(laneX(0), Y(LEADER + n * half), right, Y(LEADER + n * half), 0.1, { grey: 0.55, ...(n % 2 ? { dash: [3, 2] as [number, number] } : {}) });

  if (index === 0) {
    profile.pitches.forEach((p, i) =>
      shapes.push({ k: "text", x: laneX(i), y: Y(LEADER) - (i % 2 ? 5.2 : 1.8), size: 2.7, s: pitchClass(p), anchor: "middle" }),
    );
    const ax = x0 + W - 4.5;
    shapes.push({
      k: "poly",
      pts: [[ax, y0 + 5], [ax + 2, y0 + 10], [ax + 0.8, y0 + 10], [ax + 0.8, y0 + 24], [ax - 0.8, y0 + 24], [ax - 0.8, y0 + 10], [ax - 2, y0 + 10]],
    });
  }

  // Half-diamonds that become whole when two pieces meet squarely.
  const mark = (y: number, dir: 1 | -1, join: number) => {
    for (const x of [x0 + 2, x0 + W - 2]) {
      line(x - 1.5, y, x, y + dir * 2.5, 0.25);
      line(x + 1.5, y, x, y + dir * 2.5, 0.25);
    }
    shapes.push({ k: "text", x: x0 + 2, y: dir > 0 ? y + 5.5 : y - 3.5, size: 2.6, s: String(join), anchor: "middle" });
  };
  if (index > 0) mark(y0, 1, index);
  if (index < pieces - 1) mark(bottom, -1, index + 1);

  for (const h of holes) {
    if (h.at < from || h.at >= to) continue;
    shapes.push({ k: "hole", x: laneX(h.lane), y: Y(h.at), r: profile.holeDiameter / 2 });
    if (h.note) shapes.push({ k: "text", x: right + 1, y: Y(h.at) + 0.6, size: 1.7, s: h.note });
  }
  return shapes;
}
