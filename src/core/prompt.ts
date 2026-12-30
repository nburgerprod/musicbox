// Verbatim from the spec: users paste this into whichever AI they prefer, along with a photo.
export const TRANSCRIPTION_PROMPT = [
  "Transcribe the sheet music in the attached image into machine-readable JSON for a music box arrangement tool. Use only the notation visible in the supplied image; do not infer missing music or look up the piece elsewhere.",
  "",
  "Return only a valid JSON object, without Markdown fences or commentary, with the following structure:",
  "",
  "{\"version\":1,\"tempo\":null,\"tracks\":[{\"name\":\"Melody\",\"notes\":[{\"pitch\":60,\"start\":0,\"duration\":1}]}],\"warnings\":[]}",
  "",
  "The example note is illustrative, not part of the transcription. Replace it with the actual notes. Use integer MIDI pitches (C4 = 60), absolute start positions measured in quarter-note beats from the start of the visible score, and durations in quarter-note beats. Fractional beats are allowed. Set tempo to the printed quarter-note BPM if stated or null otherwise.",
  "",
  "Read the clefs, key signature, accidentals, time signature, rests, dotted notes, tuplets and ties. Combine tied notes into one sustained note. Preserve pickup measures and gaps from rests, and give simultaneous notes the same start position. Transcribe the melody and accompaniment into separate named tracks so either can be isolated later. Use note-name annotations as an aid, but check their octave against the stave. Do not transpose or simplify the music.",
  "",
  "Read each written measure once, in score order. Flag repeats, tempo changes, ornaments or other notation that cannot be represented faithfully by this format. If any note or timing is unclear, report the measure and issue in the warnings array. Omit unreadable notes rather than inventing them; do not guess missing measures. If timing is ambiguous, explicitly flag the affected section.",
  "",
  "Check note pitches and timings against the image before returning the JSON."
].join("\n");
