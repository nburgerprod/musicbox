import { useMemo, useState } from "react";
import type { Arrangement } from "../core/arrange";
import { cardHoles, layoutStrip, type Page, type Paper, type Shape } from "../core/layout";
import { toMidi } from "../core/midi";
import { toPdf } from "../core/pdf";
import { cardTempos } from "../core/time";
import type { Doc, Profile, Song } from "../core/types";
import { icons } from "../icons";
import { Dialog, download, fileName, plural } from "./controls";

interface Props {
  song: Song;
  doc: Doc;
  profile: Profile;
  arrangement: Arrangement;
  onClose: () => void;
}

export function PrintDialog({ song, doc, profile, arrangement: a, onClose }: Props) {
  const [paper, setPaper] = useState<Paper>("a4");
  const job = useMemo(() => layoutStrip(cardHoles(a, profile), profile, paper, song.title), [a, profile, paper, song.title]);
  const missing = a.total - a.playable;
  const repeats = a.conflicts.repeats.length;

  const saveMidi = () => {
    // Shift the chosen section to the start of the file, taking its tempo changes along.
    const from = doc.range?.from ?? 0;
    const all = cardTempos(song, doc);
    const tempos = [
      { beat: 0, bpm: all.findLast((t) => t.beat <= from)!.bpm },
      ...all.filter((t) => t.beat > from).map((t) => ({ beat: t.beat - from, bpm: t.bpm })),
    ];
    const notes = a.holes.map((n) => ({ pitch: n.pitch, start: Math.max(0, n.start - from), duration: n.duration }));
    download(toMidi(song.title, notes, tempos) as Uint8Array<ArrayBuffer>, "audio/midi", `${fileName(song.title)}-music-box.mid`);
  };

  return (
    <Dialog title="Print your card" onClose={onClose} wide>
      {(missing > 0 || repeats > 0 || job.tightJoins > 0 || !profile.verified) && (
        <ul className="notice warn">
          {missing > 0 && <li>{plural(missing, "note")} will be left off because your box doesn't have them.</li>}
          {repeats > 0 && (
            <li>{plural(repeats, "repeated note")} may not sound because the holes are too close together. They will still be printed.</li>
          )}
          {job.tightJoins > 0 && <li>{plural(job.tightJoins, "join")} had to run close to a hole. Tape carefully there.</li>}
          {!profile.verified && <li>The card's size hasn't been checked against your box yet. Try the test card first, under “Your music box”.</li>}
        </ul>
      )}
      <div className="print-bar">
        <fieldset className="segmented">
          <legend>Paper</legend>
          {(["a4", "letter"] as const).map((p) => (
            <label key={p}>
              <input type="radio" name="paper" checked={paper === p} onChange={() => setPaper(p)} />
              <span>{p === "a4" ? "A4" : "US Letter"}</span>
            </label>
          ))}
        </fieldset>
        <button
          className="btn primary"
          onClick={() => download(toPdf(job.pages, song.title), "application/pdf", `${fileName(song.title)}-card.pdf`)}
        >
          {icons.print} Download PDF
        </button>
        <button className="btn" onClick={saveMidi}>
          {icons.file} Download MIDI
        </button>
      </div>
      <p>
        {plural(a.holes.length, "hole")} on a card {(job.length / 1000).toFixed(2)} m long: {plural(job.pieces, "strip")} on{" "}
        {plural(job.pages.length, "page")}.
      </p>
      <ol className="steps">
        <li>Print at 100% or “actual size”, never “fit to page”. Check that both rulers measure 100 mm.</li>
        <li>Cut out the strips. Tape them end to end by number, so each pair of half-diamonds makes a whole one.</li>
        <li>Punch the centre of every circle, then feed it in with the arrow going first.</li>
      </ol>
      <div className="pages">
        {job.pages.slice(0, 6).map((page, i) => (
          <PagePreview key={i} page={page} label={`Page ${i + 1}`} />
        ))}
      </div>
      {job.pages.length > 6 && <p className="hint">Showing the first 6 pages. The PDF has all {job.pages.length}.</p>}
    </Dialog>
  );
}

const PagePreview = ({ page, label }: { page: Page; label: string }) => (
  <svg className="page" viewBox={`0 0 ${page.width} ${page.height}`} role="img" aria-label={label}>
    {page.shapes.map((s, i) => (
      <ShapeView key={i} s={s} />
    ))}
  </svg>
);

const grey = (g = 0) => `rgb(${g * 255} ${g * 255} ${g * 255})`;

function ShapeView({ s }: { s: Shape }) {
  switch (s.k) {
    case "line":
      return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={grey(s.grey)} strokeWidth={s.w} strokeDasharray={s.dash?.join(" ")} />;
    case "hole":
      return <circle cx={s.x} cy={s.y} r={s.r} fill="#ccc" stroke="#000" strokeWidth={0.2} />;
    case "text":
      return (
        <text x={s.x} y={s.y} fontSize={s.size} fontFamily="Helvetica, Arial, sans-serif" textAnchor={s.anchor} fill={grey(s.grey)}>
          {s.s}
        </text>
      );
    case "poly":
      return <polygon points={s.pts.map((p) => p.join(",")).join(" ")} />;
  }
}
