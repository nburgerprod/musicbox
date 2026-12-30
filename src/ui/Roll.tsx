// Piano roll. The canvas only covers the visible area and repaints as the user scrolls.
import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { pitchClass, pitchName } from "../core/pitch";
import type { ArrangedNote } from "../core/types";

const GUTTER = 46;
const TOP = 20;
const MIN_ROW = 11;
const DRAG = 4; // px before a press becomes a drag
export const SNAP = 0.25; // beats

export type RollNote = Pick<ArrangedNote, "id" | "trackId" | "pitch" | "start" | "duration" | "status">;

interface Props {
  notes: RollNote[];
  lanes: Set<number> | null; // null for the original, where every row is allowed
  colors: Map<string, string>;
  tooClose: Set<string>;
  range: { from: number; to: number } | null;
  length: number; // beats
  selected: string | null;
  playing: boolean;
  adding: boolean;
  getBeat: () => number;
  onSeek: (beat: number) => void;
  onSelect: (id: string | null) => void;
  onDrag: (id: string, semitones: number, beats: number) => void;
  onAdd: (pitch: number, beat: number) => void;
}

const snap = (b: number) => Math.round(b / SNAP) * SNAP;

export function Roll(props: Props) {
  const { notes, lanes, colors, tooClose, range, length, selected, playing, adding, getBeat } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(36); // px per beat
  const [size, setSize] = useState({ w: 600, h: 400 });
  const [, redraw] = useState(0);
  const press = useRef<{ id: string | null; x: number; y: number; dx: number; dy: number; moved: boolean; mouse: boolean } | null>(null);

  const pitches = [...notes.map((n) => n.pitch), ...(lanes ?? [])];
  const top = pitches.reduce((m, p) => Math.max(m, p), 60) + 1;
  const rows = top - pitches.reduce((m, p) => Math.min(m, p), 72) + 2;
  const rowH = Math.max(MIN_ROW, (size.h - TOP) / rows);
  const width = GUTTER + (length + 2) * zoom;
  const height = TOP + rows * rowH;
  const noteWidth = (n: RollNote) => Math.max(6, (lanes ? Math.min(n.duration, 0.25) : n.duration) * zoom - 1);

  const paint = () => {
    const el = scroller.current;
    const ctx = canvas.current?.getContext("2d");
    if (!el || !ctx) return;
    const { w, h } = size;
    const [sx, sy] = [el.scrollLeft, el.scrollTop];
    const X = (beat: number) => GUTTER + beat * zoom - sx;
    const rowY = (pitch: number) => TOP + (top - pitch) * rowH - sy;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);

    // Rows the box has no note for are shaded.
    for (let p = top; p > top - rows; p--) {
      const y = rowY(p);
      if (y > h || y + rowH < 0) continue;
      const sharp = pitchClass(p).length > 1;
      ctx.fillStyle = lanes ? (lanes.has(p) ? "#fff" : "#efe6e4") : sharp ? "#fbf4ef" : "#fff";
      ctx.fillRect(GUTTER, y, w, rowH);
      ctx.fillStyle = "#4a2c3a14";
      ctx.fillRect(GUTTER, y + rowH - 1, w, 1);
    }
    ctx.font = "500 11px 'Fredoka Variable', sans-serif";
    const every = zoom >= 24 ? 1 : zoom >= 12 ? 4 : 16;
    for (let b = Math.max(0, Math.floor(sx / zoom / every) * every); X(b) < w; b += every) {
      ctx.fillStyle = b % 4 ? "#4a2c3a12" : "#4a2c3a33";
      ctx.fillRect(X(b), TOP, 1, h);
    }

    for (const n of notes) {
      const held = press.current?.moved && press.current.id === n.id ? press.current : null;
      const x = X(n.start) + (held ? snap(held.dx / zoom) * zoom : 0);
      const nw = noteWidth(n);
      if (x > w || x + nw < GUTTER) continue;
      const y = rowY(n.pitch) + (held ? Math.round(held.dy / rowH) * rowH : 0) + 1;
      const nh = rowH - 3;
      const bad = n.status === "missing" || tooClose.has(n.id);
      const outside = range && (n.start < range.from || n.start >= range.to);
      ctx.globalAlpha = n.status === "omitted" ? 0.35 : outside ? 0.2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, nw, nh, Math.min(4, nh / 2));
      ctx.setLineDash(n.status === "omitted" ? [3, 2] : []);
      const color = colors.get(n.trackId) ?? "#4a2c3a";
      if (bad || n.status === "omitted") {
        ctx.fillStyle = bad ? "#ffe3e6" : "#fff";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = bad ? "#c8102e" : color;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.setLineDash([]);
      if (bad) {
        ctx.fillStyle = "#c8102e";
        ctx.font = `700 ${Math.min(14, nh + 3)}px 'Fredoka Variable', sans-serif`;
        ctx.fillText(n.status === "missing" ? "!" : "×", x + nw + 3, y + nh);
      } else if (n.status === "folded" || n.status === "edited" || n.status === "added") {
        // A white pip marks notes that differ from the import.
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(x + Math.min(nw / 2, 5), y + nh / 2, Math.min(2.2, nh / 3), 0, 7);
        ctx.fill();
      }
      if (n.id === selected) {
        ctx.strokeStyle = "#4a2c3a";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x - 3, y - 3, nw + 6, nh + 6, 6);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (range) {
      ctx.fillStyle = "#4a2c3a1f";
      ctx.fillRect(GUTTER, TOP, X(range.from) - GUTTER, h);
      ctx.fillRect(Math.max(GUTTER, X(range.to)), TOP, w, h);
    }

    // Ruler and note names stay put while the notes scroll beneath them.
    ctx.fillStyle = "#fff4e6";
    ctx.fillRect(0, 0, w, TOP);
    ctx.fillStyle = "#4a2c3a";
    ctx.font = "500 11px 'Fredoka Variable', sans-serif";
    const labels = zoom >= 12 ? 4 : 16;
    for (let b = Math.max(0, Math.floor(sx / zoom / labels) * labels); X(b) < w; b += labels) ctx.fillText(String(b), X(b) + 3, 14);
    const beat = getBeat();
    ctx.fillStyle = "#c03a18";
    ctx.fillRect(X(beat) - 1, 0, 2, h);
    ctx.beginPath();
    ctx.moveTo(X(beat) - 6, 0);
    ctx.lineTo(X(beat) + 6, 0);
    ctx.lineTo(X(beat), 9);
    ctx.fill();

    ctx.fillStyle = "#fff4e6";
    ctx.fillRect(0, 0, GUTTER, h);
    ctx.fillStyle = "#4a2c3a";
    ctx.fillText("Beat", 8, 14);
    for (let p = top; p > top - rows; p--) {
      const y = rowY(p);
      if (y < TOP - 2 || y > h) continue;
      ctx.globalAlpha = lanes && !lanes.has(p) ? 0.45 : 1;
      ctx.fillText(pitchName(p), 8, y + rowH / 2 + 4);
    }
    ctx.globalAlpha = 1;
  };

  useLayoutEffect(() => {
    const el = scroller.current!;
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const c = canvas.current!;
    const [w, h] = [Math.round(size.w * devicePixelRatio), Math.round(size.h * devicePixelRatio)];
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
    paint();
  });
  useEffect(() => void document.fonts.ready.then(() => redraw((n) => n + 1)), []);

  // Follow the playhead.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const el = scroller.current!;
      const x = getBeat() * zoom - el.scrollLeft;
      if (x < 0 || x > size.w - GUTTER - 40) el.scrollLeft = getBeat() * zoom - 30;
      paint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }); // re-subscribes after each render so it always paints current notes

  // Bring a newly selected note into view.
  useEffect(() => {
    const n = notes.find((n) => n.id === selected);
    const el = scroller.current!;
    if (!n || press.current) return;
    const x = n.start * zoom;
    const y = (top - n.pitch) * rowH;
    if (x < el.scrollLeft || x > el.scrollLeft + size.w - GUTTER - 30) el.scrollLeft = x - size.w / 3;
    if (y < el.scrollTop || y > el.scrollTop + size.h - TOP - rowH) el.scrollTop = y - size.h / 2;
  }, [selected]);

  const locate = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const el = scroller.current!;
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    return {
      px,
      py,
      beat: Math.max(0, (px - GUTTER + el.scrollLeft) / zoom),
      pitch: top - Math.floor((py - TOP + el.scrollTop) / rowH),
    };
  };

  const down = (e: PointerEvent) => {
    if (e.button) return;
    const { px, py, beat, pitch } = locate(e);
    if (px < GUTTER) return;
    if (py < TOP) return props.onSeek(beat);
    const slack = (e.pointerType === "mouse" ? 3 : 10) / zoom;
    const hit = notes.findLast((n) => n.pitch === pitch && beat >= n.start - slack && beat <= n.start + noteWidth(n) / zoom + slack);
    press.current = { id: hit?.id ?? null, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false, mouse: e.pointerType !== "touch" };
    if (hit) {
      props.onSelect(hit.id);
      if (lanes && press.current.mouse) canvas.current!.setPointerCapture(e.pointerId);
    }
  };
  const move = (e: PointerEvent) => {
    const p = press.current;
    if (!p) return;
    p.dx = e.clientX - p.x;
    p.dy = e.clientY - p.y;
    // Fingers scroll; touch users move notes with the buttons instead.
    if (p.id && p.mouse && lanes && Math.hypot(p.dx, p.dy) > DRAG) p.moved = true;
    if (p.moved) paint();
  };
  const up = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    if (p.id && p.moved) props.onDrag(p.id, -Math.round(p.dy / rowH), snap(p.dx / zoom));
    else if (!p.id && Math.hypot(p.dx, p.dy) <= DRAG) {
      const { beat, pitch } = locate(e);
      if (adding && lanes) props.onAdd(pitch, Math.floor(beat / SNAP) * SNAP);
      else {
        props.onSelect(null);
        props.onSeek(beat);
      }
    }
    paint();
  };

  return (
    <div className="roll-wrap">
      <div className="roll" ref={scroller} onScroll={paint}>
        <div style={{ width, height, minWidth: "100%" }}>
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Piano roll with ${notes.length} notes`}
            style={{ width: size.w, height: size.h, cursor: adding ? "crosshair" : "default" }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              press.current = null;
              paint();
            }}
          />
        </div>
      </div>
      <label className="zoom">
        Zoom
        <input type="range" min={6} max={140} value={zoom} onChange={(e) => setZoom(+e.target.value)} />
      </label>
    </div>
  );
}
