import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type PlayNote, Player } from "../audio";
import { arrange } from "../core/arrange";
import { pitchName } from "../core/pitch";
import { beatToSec, cardTempos, scaledTempos, secToBeat } from "../core/time";
import { ADDED, type ArrangedNote, type Doc, type Edit, type Profile, type Song } from "../core/types";
import { icons } from "../icons";
import { BoxDialog } from "./BoxDialog";
import { NumberField, plural } from "./controls";
import { PrintDialog } from "./PrintDialog";
import { Problems } from "./Problems";
import { Roll, type RollNote, SNAP } from "./Roll";

const PALETTE = ["#d6336c", "#2f6fe4", "#0f8a7e", "#7c4ddb", "#c25a00", "#4d7c0f", "#0e7fa8", "#a03e99"];
const HISTORY = 200;

interface Props {
  song: Song;
  initial: Doc;
  profile: Profile;
  onProfile: (p: Profile) => void;
  onSave: (doc: Doc) => boolean;
  onLeave: () => void;
}

const shiftText = (t: number) => (t === 0 ? "Original key" : `${plural(Math.abs(t), "step")} ${t > 0 ? "higher" : "lower"}`);
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec) % 60).padStart(2, "0")}`;

export function Workspace({ song, initial, profile, onProfile, onSave, onLeave }: Props) {
  const [history, setHistory] = useState({ past: [] as Doc[], doc: initial, future: [] as Doc[] });
  const { doc } = history;
  const change = useCallback(
    (update: Partial<Doc> | ((d: Doc) => Partial<Doc>)) =>
      setHistory((h) => ({
        past: [...h.past, h.doc].slice(-HISTORY),
        doc: { ...h.doc, ...(typeof update === "function" ? update(h.doc) : update) },
        future: [],
      })),
    [],
  );
  const undo = useCallback(
    () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), doc: h.past.at(-1)!, future: [h.doc, ...h.future] } : h)),
    [],
  );
  const redo = useCallback(
    () => setHistory((h) => (h.future.length ? { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) } : h)),
    [],
  );

  const [saved, setSaved] = useState(true);
  useEffect(() => setSaved(onSave(doc)), [doc]);

  const [view, setView] = useState<"box" | "original">("box");
  const [muted, setMuted] = useState<string[]>([]);
  const [solo, setSolo] = useState<string[]>([]);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<"box" | "print" | null>(null);
  const [showWarnings, setShowWarnings] = useState(true);
  const [, redraw] = useState(0);

  const a = useMemo(() => arrange(song, doc, profile), [song, doc, profile]);
  const lanes = useMemo(() => new Set(profile.pitches), [profile]);
  const colors = useMemo(
    () => new Map([...song.tracks.map((t, i) => [t.id, PALETTE[i % PALETTE.length]] as const), [ADDED, "#4a2c3a"] as const]),
    [song],
  );
  const tooClose = useMemo(() => new Set(a.conflicts.repeats.map((r) => r.note.id)), [a]);
  const songEnd = useMemo(() => {
    let end = 4;
    for (const t of song.tracks) for (const n of t.notes) end = Math.max(end, n.start + n.duration);
    return Math.ceil(end);
  }, [song]);
  const originals = useMemo<RollNote[]>(
    () =>
      song.tracks
        .filter((t) => doc.include.includes(t.id))
        .flatMap((t) => t.notes.map((n) => ({ ...n, trackId: t.id, status: "ok" as const })))
        .sort((x, y) => x.start - y.start),
    [song, doc.include],
  );
  const length = a.notes.reduce((m, n) => Math.max(m, n.start + 1), songEnd);

  // ---- Playback ----------------------------------------------------------------

  const player = useRef<Player>(null);
  player.current ??= new Player();
  const resting = useRef(doc.range?.from ?? 0); // playhead while stopped, in beats
  const tempos = useMemo(() => (view === "box" ? cardTempos(song, doc) : scaledTempos(song, doc.bpm)), [view, song, doc]);
  const live = useRef(tempos); // tempos the sounding notes were scheduled with
  const playingRef = useRef(false);

  const getBeat = useCallback(
    () => (playingRef.current ? secToBeat(live.current, player.current!.position()) : resting.current),
    [],
  );
  const stop = useCallback(() => {
    resting.current = getBeat();
    playingRef.current = false;
    player.current!.stop();
    setPlaying(false);
  }, [getBeat]);

  const audible = useMemo(() => {
    const heard = (n: RollNote) => (solo.length ? solo.includes(n.trackId) : !muted.includes(n.trackId));
    const within = (n: RollNote) => !doc.range || (n.start >= doc.range.from && n.start < doc.range.to);
    // Holes too close to sound are silent here too, so the preview is honest.
    const list: RollNote[] = view === "box" ? a.holes.filter((n) => !tooClose.has(n.id)) : originals.filter(within);
    return list.filter(heard).map<PlayNote>((n) => {
      const at = beatToSec(tempos, n.start);
      return { at, length: beatToSec(tempos, n.start + n.duration) - at, pitch: n.pitch };
    });
  }, [view, a, tooClose, originals, muted, solo, doc.range, tempos]);
  const endBeat = doc.range ? Math.min(doc.range.to, length) : length;

  const playFrom = useCallback(
    (beat: number) => {
      live.current = tempos;
      playingRef.current = true;
      setPlaying(true);
      player.current!.play(audible, beatToSec(tempos, beat), beatToSec(tempos, endBeat), speed, view === "box" ? "box" : "plain", () => {
        playingRef.current = false;
        resting.current = doc.range?.from ?? 0;
        setPlaying(false);
      });
    },
    [tempos, audible, endBeat, speed, view, doc.range],
  );
  // Changes made while playing take effect from the current spot.
  useEffect(() => {
    if (playingRef.current) playFrom(getBeat());
  }, [playFrom, getBeat]);
  useEffect(() => () => player.current!.stop(), []);

  const toggle = useCallback(() => {
    if (playingRef.current) return stop();
    const from = doc.range?.from ?? 0;
    const here = resting.current;
    playFrom(here < from || here >= endBeat - 0.01 ? from : here);
  }, [stop, playFrom, doc.range, endBeat]);
  const seek = (beat: number) => {
    resting.current = beat;
    if (playingRef.current) playFrom(beat);
    else redraw((n) => n + 1);
  };

  // ---- Editing -----------------------------------------------------------------

  const editNotes = useCallback(
    (notes: ArrangedNote[], make: (n: ArrangedNote, e: Edit) => Edit) =>
      change((d) => {
        const edits = { ...d.edits };
        for (const n of notes) edits[n.id] = make(n, edits[n.id] ?? {});
        return { edits };
      }),
    [change],
  );
  const transpose = a.transpose;
  const moveTo = useCallback(
    (notes: ArrangedNote[], pitch: number) => editNotes(notes, (n, e) => ({ ...e, omit: false, shift: pitch - transpose - n.source.pitch })),
    [editNotes, transpose],
  );
  const moveBy = useCallback(
    (note: ArrangedNote, beats: number) =>
      editNotes([note], (n, e) => ({ ...e, move: Math.max(0, n.start + beats) - n.source.start })),
    [editNotes],
  );
  const omit = useCallback(
    (notes: ArrangedNote[]) => {
      const drop = new Set(notes.filter((n) => n.trackId === ADDED).map((n) => n.id));
      change((d) => {
        const edits = { ...d.edits };
        for (const n of notes) if (!drop.has(n.id)) edits[n.id] = { ...edits[n.id], omit: true };
        return { edits, added: d.added.filter((n) => !drop.has(n.id)) };
      });
    },
    [change],
  );

  const note = view === "box" ? a.notes.find((n) => n.id === selected) : undefined;
  const step = useCallback(
    (n: ArrangedNote, dir: 1 | -1) => {
      const options = profile.pitches.filter((p) => (p - n.pitch) * dir > 0);
      if (options.length) moveTo([n], dir > 0 ? Math.min(...options) : Math.max(...options));
    },
    [profile, moveTo],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (dialog || target.closest("input:not([type=checkbox]), textarea, select, dialog")) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) (key === "y" || e.shiftKey ? redo : undo)();
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (key === " " && !target.closest("button, summary, input")) toggle();
      else if (key === "escape") {
        setSelected(null);
        setAdding(false);
      } else if (note && key === "arrowup") step(note, 1);
      else if (note && key === "arrowdown") step(note, -1);
      else if (note && (key === "arrowleft" || key === "arrowright")) {
        const next = a.notes[a.notes.indexOf(note) + (key === "arrowright" ? 1 : -1)];
        if (next) setSelected(next.id);
      } else if (note && (key === "delete" || key === "backspace")) omit([note]);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [a, note, dialog, undo, redo, toggle, step, omit]);

  // ---- View --------------------------------------------------------------------

  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const percent = a.total ? Math.floor((a.playable / a.total) * 100) : 0;
  const changed = a.notes.filter((n) => n.status !== "ok" && n.status !== "missing").length;
  const unit = doc.feedMode === "beat" ? "beat" : "second";
  const range = doc.range ?? { from: 0, to: songEnd };
  const setRange = (from: number, to: number) => {
    if (to <= from) return;
    change({ range: from <= 0 && to >= songEnd ? null : { from, to } });
  };
  const choices = a.fits.slice(0, 4);
  if (!choices.some((f) => f.transpose === a.transpose)) choices.push(a.fits.find((f) => f.transpose === a.transpose)!);
  const seconds = a.holes.length ? beatToSec(cardTempos(song, doc), a.holes.at(-1)!.start) - beatToSec(cardTempos(song, doc), a.holes[0].start) : 0;

  return (
    <div className="work">
      <header className="topbar">
        <button className="btn" onClick={() => { stop(); onLeave(); }}>
          {icons.left} Tunes
        </button>
        <h1>{song.title}</h1>
        <button className="btn round" aria-label="Undo" title="Undo" disabled={!history.past.length} onClick={undo}>
          {icons.undo}
        </button>
        <button className="btn round" aria-label="Redo" title="Redo" disabled={!history.future.length} onClick={redo}>
          {icons.redo}
        </button>
        <button className="btn primary" disabled={!a.holes.length} onClick={() => { stop(); setDialog("print"); }}>
          {icons.print} Print card
        </button>
      </header>

      {!saved && <p className="notice warn">This tune can't be saved in your browser, so finish it before closing the page.</p>}
      {showWarnings && song.warnings.length > 0 && (
        <div className="notice warn">
          <strong>The transcription flagged {plural(song.warnings.length, "thing")} to check by ear:</strong>
          <ul>
            {song.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          <button className="btn small" onClick={() => setShowWarnings(false)}>
            Hide
          </button>
        </div>
      )}

      <div className="columns">
        <aside>
          <section className="card">
            <h2>Tracks</h2>
            <p className="hint">Tick what goes on the card. Solo and mute only change what you hear.</p>
            <ul className="tracks">
              {song.tracks.map((t) => {
                const on = doc.include.includes(t.id);
                const pitches = t.notes.map((n) => n.pitch);
                const low = pitches.reduce((m, p) => Math.min(m, p));
                const high = pitches.reduce((m, p) => Math.max(m, p));
                return (
                  <li key={t.id} className={on ? "" : "off"}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={on}
                        style={{ accentColor: colors.get(t.id) }}
                        onChange={() => change({ include: flip(doc.include, t.id) })}
                      />
                      <span>
                        <strong style={{ color: colors.get(t.id) }}>{t.name}</strong>
                        <small>
                          {plural(t.notes.length, "note")}, {t.drums ? "drums: best left out" : `${pitchName(low)} to ${pitchName(high)}`}
                          {t.instrument && !t.drums && t.instrument !== t.name && `, ${t.instrument}`}
                          {t.channel && `, channel ${t.channel}`}
                        </small>
                      </span>
                    </label>
                    <button className="btn small" aria-pressed={solo.includes(t.id)} aria-label={`Solo ${t.name}`} onClick={() => setSolo(flip(solo, t.id))}>
                      Solo
                    </button>
                    <button className="btn small" aria-pressed={muted.includes(t.id)} aria-label={`Mute ${t.name}`} onClick={() => setMuted(flip(muted, t.id))}>
                      Mute
                    </button>
                  </li>
                );
              })}
            </ul>
            <details open={!!doc.range || undefined}>
              <summary>Use only part of the tune</summary>
              <div className="grid">
                <NumberField label="From beat" value={range.from} min={0} max={songEnd} step={1} onCommit={(v) => setRange(v, range.to)} />
                <NumberField label="To beat" value={range.to} min={0} max={songEnd} step={1} onCommit={(v) => setRange(range.from, v)} />
              </div>
              <p className="hint">Or click in the picture to place the red line, then:</p>
              <span className="fixes">
                <button className="btn small" onClick={() => setRange(Math.round(getBeat()), range.to)}>
                  Start here
                </button>
                <button className="btn small" onClick={() => setRange(range.from, Math.round(getBeat()))}>
                  End here
                </button>
                {doc.range && (
                  <button className="btn small" onClick={() => change({ range: null })}>
                    Whole tune
                  </button>
                )}
              </span>
            </details>
          </section>

          <section className="card">
            <h2>Fit to your box</h2>
            <button className="box-chip" onClick={() => setDialog("box")}>
              {icons.box}
              <span>
                <strong>{profile.name}</strong>
                <small>{profile.verified ? "Checked against your box" : "Sizes not checked yet"}</small>
              </span>
              {icons.right}
            </button>

            <fieldset className="keys">
              <legend>Pitch</legend>
              {choices.map((f, i) => (
                <label key={f.transpose}>
                  <input
                    type="radio"
                    name="key"
                    checked={f.transpose === a.transpose}
                    onChange={() => change({ transpose: i === 0 ? "auto" : f.transpose })}
                  />
                  <span>
                    {shiftText(f.transpose)}
                    {i === 0 && <em>Best fit</em>}
                  </span>
                  <b>
                    {f.playable} of {f.total}
                  </b>
                </label>
              ))}
            </fieldset>
            <label className="check">
              <input type="checkbox" checked={doc.fold} onChange={(e) => change({ fold: e.target.checked })} />
              <span>
                Move other notes to the nearest octave
                <small>Same note name, but higher or lower.</small>
              </span>
            </label>

            <div className="grid">
              <NumberField label="Speed" value={doc.bpm} min={20} max={400} unit="beats/min" onCommit={(bpm) => change({ bpm })} />
              <NumberField label="Card used" value={a.feed} min={1} max={100} unit={`mm/${unit}`} onCommit={(feed) => change({ feed })} />
            </div>
            {!song.tempoKnown && <p className="hint">No speed was given, so this starts at {doc.bpm}. Change it until it sounds right.</p>}
            {doc.feed !== "auto" && (
              <button className="btn small" onClick={() => change({ feed: "auto" })}>
                Choose card length for me
              </button>
            )}
            {song.tempos.length > 1 && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={doc.feedMode === "second"}
                  onChange={(e) => change({ feedMode: e.target.checked ? "second" : "beat", feed: "auto" })}
                />
                <span>
                  Keep the tune's speed changes
                  <small>Spaces the holes by time, so a steady crank speeds up and slows down.</small>
                </span>
              </label>
            )}
          </section>
        </aside>

        <main>
          <section className="card stage">
            <div className="transport">
              <button className="btn primary play" onClick={toggle}>
                {playing ? icons.pause : icons.play} {playing ? "Pause" : "Play"}
              </button>
              <button className="btn round" aria-label="Back to the start" title="Back to the start" onClick={() => seek(doc.range?.from ?? 0)}>
                {icons.start}
              </button>
              <fieldset className="segmented">
                <legend className="sr">Version</legend>
                {(["original", "box"] as const).map((v) => (
                  <label key={v}>
                    <input type="radio" name="view" checked={view === v} onChange={() => setView(v)} />
                    <span>{v === "box" ? "Music box" : "Original"}</span>
                  </label>
                ))}
              </fieldset>
              <label className="field">
                <span>Playback</span>
                <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                    <option key={s} value={s}>
                      {s}×
                    </option>
                  ))}
                </select>
              </label>
              {view === "box" && (
                <button className="btn" aria-pressed={adding} onClick={() => setAdding(!adding)}>
                  {icons.plus} Add notes
                </button>
              )}
            </div>

            <Roll
              notes={view === "box" ? a.notes : originals}
              lanes={view === "box" ? lanes : null}
              colors={colors}
              tooClose={view === "box" ? tooClose : new Set()}
              range={doc.range}
              length={length}
              selected={view === "box" ? selected : null}
              playing={playing}
              adding={adding && view === "box"}
              getBeat={getBeat}
              onSeek={seek}
              onSelect={setSelected}
              onDrag={(id, semitones, beats) => {
                const n = a.notes.find((n) => n.id === id);
                if (n && (semitones || beats))
                  editNotes([n], (n, e) => ({
                    ...e,
                    shift: n.pitch + semitones - transpose - n.source.pitch,
                    move: Math.max(0, n.start + beats) - n.source.start,
                  }));
              }}
              onAdd={(pitch, start) => {
                const id = `${ADDED}:${crypto.randomUUID?.() ?? Math.random()}`;
                change((d) => ({ added: [...d.added, { id, pitch: pitch - transpose, start, duration: 1 }] }));
                setSelected(id);
              }}
            />

            {view === "box" ? (
              note ? (
                <div className="inspector" aria-live="polite">
                  <p>
                    <strong>{pitchName(note.pitch)}</strong> at beat {+note.start.toFixed(2)}. {describe(note, transpose, tooClose.has(note.id))}
                  </p>
                  <span className="fixes">
                    <button className="btn small" onClick={() => step(note, 1)}>{icons.up} Higher</button>
                    <button className="btn small" onClick={() => step(note, -1)}>{icons.down} Lower</button>
                    <button className="btn small" onClick={() => moveBy(note, -SNAP)}>{icons.left} Earlier</button>
                    <button className="btn small" onClick={() => moveBy(note, SNAP)}>{icons.right} Later</button>
                    {note.status === "omitted" ? (
                      <button className="btn small" onClick={() => editNotes([note], (_, e) => ({ ...e, omit: false }))}>Put back</button>
                    ) : (
                      <button className="btn small" onClick={() => omit([note])}>{icons.close} {note.trackId === ADDED ? "Delete" : "Leave out"}</button>
                    )}
                    {doc.edits[note.id] && (
                      <button
                        className="btn small"
                        onClick={() => change((d) => ({ edits: Object.fromEntries(Object.entries(d.edits).filter(([id]) => id !== note.id)) }))}
                      >
                        {icons.undo} Reset note
                      </button>
                    )}
                  </span>
                </div>
              ) : (
                <ul className="legend">
                  <li><i className="k-row" /> Not on your box</li>
                  <li><i className="k-bad">!</i> Can't play</li>
                  <li><i className="k-bad">×</i> Too soon to repeat</li>
                  <li><i className="k-pip" /> Changed</li>
                  <li><i className="k-omit" /> Left out</li>
                  <li>{adding ? "Click a white row to add a note." : "Click a note to change it."}</li>
                </ul>
              )
            ) : (
              <p className="hint">This is the tune as imported. Switch to Music box to hear and edit your card.</p>
            )}
          </section>

          <section className="card">
            <div className="summary" aria-live="polite">
              <span><b>{percent}%</b> of notes play</span>
              <span><b>{a.holes.length}</b> {a.holes.length === 1 ? "hole" : "holes"}</span>
              <span><b>{clock(seconds)}</b> long</span>
              <span><b>{changed}</b> changed or left out</span>
              {(Object.keys(doc.edits).length > 0 || doc.added.length > 0) && (
                <button className="btn small" onClick={() => change({ edits: {}, added: [] })}>
                  {icons.undo} Undo all note edits
                </button>
              )}
            </div>
            <Problems
              arrangement={a}
              profile={profile}
              unit={unit}
              onSelect={(id) => {
                setView("box");
                setSelected(id);
              }}
              onMoveTo={moveTo}
              onOmit={omit}
              onFeed={(feed) => change({ feed })}
              onFold={() => change({ fold: true })}
            />
          </section>
        </main>
      </div>

      {dialog === "box" && <BoxDialog profile={profile} onSave={onProfile} onClose={() => setDialog(null)} />}
      {dialog === "print" && <PrintDialog song={song} doc={doc} profile={profile} arrangement={a} onClose={() => setDialog(null)} />}
    </div>
  );
}

function describe(n: ArrangedNote, transpose: number, close: boolean): string {
  const was = pitchName(n.source.pitch + transpose);
  if (n.status === "missing") return "Your box doesn't have this note.";
  if (n.status === "omitted") return "Left off the card.";
  if (close) return "Too close to the same note before it, so it won't sound.";
  if (n.status === "folded") return `Moved here from ${was}.`;
  if (n.status === "edited") return `You changed this. It was ${was} at beat ${+n.source.start.toFixed(2)}.`;
  if (n.status === "added") return "You added this.";
  return "Plays as written.";
}
