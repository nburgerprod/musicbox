# Music Box MIDI Converter — MVP

## Goal
A small browser-based tool for adapting user-supplied MIDI files or transcribed sheet music into playable punch-card arrangements for a hand-cranked music box. Designed for someone with little musical knowledge.

## Workflow
1. Import a local MIDI file, a structured JSON file, or pasted JSON from an external AI sheet-music transcription.
2. List tracks and any available instrument/channel information, with note counts, pitch ranges, and solo/mute controls. Allow multiple tracks to be included.
3. Optionally select a time range to extract.
4. Select a music box profile and automatically find the best pitch transposition.
5. Preview the original selected tracks and converted arrangement, and resolve any unplayable notes.
6. Export a printable punch-card PDF and the converted MIDI.

## Sheet music import via AI
Avoid building optical music recognition or integrating a paid AI API. Provide a **Copy transcription prompt** action so the user can submit a photo or screenshot of sheet music to their preferred AI, then paste the resulting JSON or import a .json file.

### JSON interchange format (v1)
Example using synthetic notes:

```json
{
  "version": 1,
  "tempo": 100,
  "tracks": [
    {
      "name": "Melody",
      "notes": [
        {"pitch": 60, "start": 0, "duration": 1},
        {"pitch": 64, "start": 1.5, "duration": 0.5}
      ]
    }
  ],
  "warnings": []
}
```

- `version`: required, integer 1.
- `tempo`: quarter-note beats per minute, positive number or null if unspecified. If null, default to 100 BPM in the UI and allow adjustment.
- `tracks`: array of named tracks, keeping melody and accompaniment separate where possible.
- `pitch`: integer MIDI note number 0–127 (middle C / C4 = 60).
- `start`: absolute onset in quarter-note beats from the beginning of the supplied score, zero or greater.
- `duration`: positive length in quarter-note beats. Fractional beats are allowed. Silence is represented by gaps; simultaneous notes share a start time.
- `warnings`: array of human-readable strings describing uncertain, omitted or unsupported notation.
- Validate structure and numerical values before import, report actionable errors and display transcription warnings. Normalise valid JSON and MIDI into the same internal representation.

### Copyable AI transcription prompt

> Transcribe the sheet music in the attached image into machine-readable JSON for a music box arrangement tool. Use only the notation visible in the supplied image; do not infer missing music or look up the piece elsewhere.
>
> Return only a valid JSON object, without Markdown fences or commentary, with the following structure:
>
> {"version":1,"tempo":null,"tracks":[{"name":"Melody","notes":[{"pitch":60,"start":0,"duration":1}]}],"warnings":[]}
>
> The example note is illustrative, not part of the transcription. Replace it with the actual notes. Use integer MIDI pitches (C4 = 60), absolute start positions measured in quarter-note beats from the start of the visible score, and durations in quarter-note beats. Fractional beats are allowed. Set tempo to the printed quarter-note BPM if stated or null otherwise.
>
> Read the clefs, key signature, accidentals, time signature, rests, dotted notes, tuplets and ties. Combine tied notes into one sustained note. Preserve pickup measures and gaps from rests, and give simultaneous notes the same start position. Transcribe the melody and accompaniment into separate named tracks so either can be isolated later. Use note-name annotations as an aid, but check their octave against the stave. Do not transpose or simplify the music.
>
> Read each written measure once, in score order. Flag repeats, tempo changes, ornaments or other notation that cannot be represented faithfully by this format. If any note or timing is unclear, report the measure and issue in the warnings array. Omit unreadable notes rather than inventing them; do not guess missing measures. If timing is ambiguous, explicitly flag the affected section.
>
> Check note pitches and timings against the image before returning the JSON.

Audio preview and manual editing are essential for reviewing AI transcription errors before printing.

## Automatic fitting
- Represent supported pitches as an explicit list of MIDI note numbers, not just a minimum and maximum range.
- Evaluate sensible semitone transpositions and rank them by the proportion of notes that are playable, preferring smaller shifts when otherwise equivalent.
- Preserve timing and musical intervals when transposing.
- Offer octave folding for remaining incompatible notes. Allow manual pitch substitution or omission, with all changes visibly flagged.
- Report playable note coverage and mechanical conflicts, including consecutive holes on the same pitch that are too close together.
- Keep the original imported material unchanged; make transformations reversible.

## Editor and preview
- Simple piano roll showing note positions, selected tracks and unsupported pitches.
- Playback with a music-box-like sound for the converted version.
- Adjustable playback speed, transport controls, and basic note editing.
- Show the current conversion settings and unresolved conflicts without requiring music theory knowledge.

## Music box profiles and printing
Initially target the family's 30-note music box. The actual pitch mapping and card dimensions must be verified against the physical box before treating any preset as authoritative.
- Configurable pitch list in physical lane order, strip width, lane spacing, hole diameter, longitudinal spacing and minimum repeat distance.
- Configurable paper-feed distance per beat or second.
- Generate print-ready vector PDF at true physical size (100% print scale), with punch centres, page alignment marks, and a calibration ruler. Support multi-page strips.
- Warn about unsupported notes and mechanical conflicts before export.

## Architecture
- Static, client-side web app suitable for GitHub Pages; no backend, account or uploads.
- Suggested stack: TypeScript, React, Vite, a MIDI parser (e.g. @tonejs/midi), Web Audio, Canvas or SVG for the piano roll, and vector PDF generation.
- Separate MIDI/JSON parsing, shared note representation, pitch fitting, physical layout and rendering into testable modules.
- Test using small synthetic MIDI and JSON fixtures (including invalid JSON, fractional timings and transcription warnings), including multi-track files, missing pitches, tempo changes, repeated notes and PDF geometry.

## MVP boundaries
Prioritise import → isolate → auto-fit → preview → print. No built-in optical music recognition, AI API integration, automatic audio transcription, full DAW functionality, online MIDI catalogue, or cloud synchronisation. MusicXML import can be considered later. Use only user-imported music or original test material.

Implementation and visual design are intentionally open beyond these requirements.
