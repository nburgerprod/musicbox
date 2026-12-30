import { useRef, useState } from "react";
import { EXAMPLE } from "../core/example";
import { parseMidi } from "../core/midi";
import { ImportError, parseJson } from "../core/parseJson";
import { TRANSCRIPTION_PROMPT } from "../core/prompt";
import type { Song } from "../core/types";
import { icons } from "../icons";

const COLORS = ["#ff5f8f", "#ff7a59", "#e89200", "#1fa598", "#4f8bff", "#8b5cf6"];

async function importFile(file: File): Promise<Song> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = file.name.replace(/\.[^.]+$/, "");
  const isMidi = String.fromCharCode(...bytes.slice(0, 4)) === "MThd";
  if (isMidi) return parseMidi(bytes, title);
  if (/\.(json|txt)$/i.test(file.name)) return parseJson(new TextDecoder().decode(bytes), title);
  throw new ImportError([`"${file.name}" isn't a MIDI or JSON file. MIDI files usually end in .mid or .midi.`]);
}

interface Props {
  onOpen: (song: Song) => void;
  saved: { title: string; resume: () => void } | null;
}

export function Start({ onOpen, saved }: Props) {
  const [problems, setProblems] = useState<{ from: "file" | "paste"; list: string[] } | null>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const attempt = async (from: "file" | "paste", load: () => Song | Promise<Song>) => {
    try {
      onOpen(await load());
    } catch (e) {
      setProblems({ from, list: e instanceof ImportError ? e.problems : ["Something went wrong while reading that."] });
    }
  };
  const copy = async () => {
    try {
      // Missing altogether on plain http:// addresses other than localhost.
      await navigator.clipboard.writeText(TRANSCRIPTION_PROMPT);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  const errors = (from: "file" | "paste") =>
    problems?.from === from && (
      <div className="notice bad" role="alert">
        <strong>That didn't import.</strong>
        <ul>
          {problems.list.slice(0, 8).map((p) => (
            <li key={p}>{p}</li>
          ))}
          {problems.list.length > 8 && <li>…and {problems.list.length - 8} more.</li>}
        </ul>
      </div>
    );

  return (
    <main className="start">
      <header>
        <h1 className="title" aria-label="Music Box Maker">
          {[..."Music Box Maker"].map((ch, i) => (
            <span key={i} style={{ color: COLORS[i % COLORS.length] }}>
              {ch}
            </span>
          ))}
        </h1>
        <p>Turn a tune into a card you can punch and play on a hand-cranked music box.</p>
      </header>

      {saved && (
        <button className="btn wide" onClick={saved.resume}>
          {icons.right} Carry on with “{saved.title}”
        </button>
      )}

      <div className="start-cards">
        <section
          className={`card drop ${over ? "over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) void attempt("file", () => importFile(file));
          }}
        >
          <h2>I have a music file</h2>
          <p>Choose a MIDI file, or drop one here. It stays on your device.</p>
          <button className="btn primary" onClick={() => picker.current!.click()}>
            {icons.file} Choose a file
          </button>
          <input
            ref={picker}
            type="file"
            hidden
            accept=".mid,.midi,.json,.txt,audio/midi,audio/x-midi,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void attempt("file", () => importFile(file));
            }}
          />
          {errors("file")}
          <hr />
          <p>Nothing to hand? Try a short tune written for this app.</p>
          <button className="btn" onClick={() => onOpen(EXAMPLE)}>
            {icons.play} Open the example
          </button>
        </section>

        <section className="card">
          <h2>I have sheet music</h2>
          <ol className="steps">
            <li>
              <p>Copy these instructions.</p>
              <button className="btn primary" onClick={copy}>
                {copied === "yes" ? icons.check : icons.copy} {copied === "yes" ? "Copied" : "Copy transcription prompt"}
              </button>
              <details open={copied === "failed" || undefined}>
                <summary>{copied === "failed" ? "Couldn't copy: select the text instead" : "Read them first"}</summary>
                <pre className="prompt">{TRANSCRIPTION_PROMPT}</pre>
              </details>
            </li>
            <li>
              <p>Paste them into an AI chat that accepts pictures, with a clear photo of the music.</p>
            </li>
            <li>
              <label htmlFor="answer">Paste its whole answer here.</label>
              <textarea
                id="answer"
                rows={5}
                spellCheck={false}
                placeholder='{"version":1, …'
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button className="btn primary" disabled={!text.trim()} onClick={() => attempt("paste", () => parseJson(text))}>
                {icons.right} Import answer
              </button>
              {errors("paste")}
            </li>
          </ol>
          <p className="hint">AIs do misread music. Listen to the result before you punch anything.</p>
        </section>
      </div>
    </main>
  );
}
