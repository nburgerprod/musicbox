# Music Box Converter: build plan

Requirements are in `Music-Box-MIDI-Converter-Spec.md`. This file records how we will build them.
Style reference: [picslide](https://github.com/networkburger/picslide).

## Stack

| Concern | Choice | Why |
| --- | --- | --- |
| App | TypeScript, Vite, React | The workspace has far more form state than picslide |
| MIDI in/out | `midi-file` | The library beneath `@tonejs/midi`; lets us split channels ourselves |
| PDF | Our own small writer (`src/core/pdf.ts`) | Only lines, circles and text are needed |
| Sound | Web Audio, synthesised | As picslide: no audio files |
| Tests | Vitest for core logic, Playwright for the whole app | |
| Offline / hosting | Small service worker, picslide's GitHub Pages workflow | |

## Look and feel

**Take from picslide:** Fredoka font, cream background with soft colour blobs, plum ink `#4a2c3a`,
coral/pink/teal/yellow/purple/blue accents, white rounded cards with a solid bottom shadow, bouncy
button presses, inline rounded stroke icons, bottom sheets for choices.

**Change, because this is a reading and editing tool rather than a toddler's game:**

- Text labels on every action, not icon-only buttons.
- Normal scrolling, text selection and pinch zoom (picslide turns all three off).
- Animation only as feedback, honouring `prefers-reduced-motion`. No floating title.
- Calm white surface behind the piano roll, so colour can carry meaning: one colour per track, and
  problems marked by shape as well as colour.

## Screens

1. **Start:** drop or choose a MIDI/JSON file; paste JSON; copy the transcription prompt; try a
   built-in original example.
2. **Workspace:** one screen, with steps the user can revisit in any order.
   - *Tracks:* include, solo, mute, note count, range, instrument/channel; optional time range.
   - *Fit:* music box, best transposition with alternatives, octave folding, tempo, card feed.
   - *Piano roll + transport:* Original / Music box toggle, speed, note editing, undo.
   - *Problems:* plain-language list; selecting one jumps to the note and offers fixes.
3. **Print sheet:** remaining warnings, paper size, page preview, PDF and MIDI download.

## Modules

See the code map in `README.md`. Everything in `src/core/` is pure and has no DOM access.

### Decisions

- **The imported song is never changed.** The arrangement is always recomputed from song, settings
  and an edit list, so undo and "reset" fall out of the design.
- **Positions are stored in beats**, with a tempo map alongside. Card feed defaults to mm per beat.
  Per-second feed uses the tempo map, which keeps written tempo changes audible at a steady crank.
- **Fit ranking:** highest playable share, then smallest shift. Range −36 to +36 semitones.
- **Repeat conflicts are measured in mm**, so they depend on card feed. The app can suggest the
  smallest feed that clears them, and show the resulting card length.
- **Note duration affects original playback only.** A music box plucks, so every hole is the same.
- **PDF:** A4 or Letter, strips tiled along the page with alignment marks, lane names, page numbers,
  100 mm ruler and a "print at 100%" note. Holes are never split across a page join.
- Work in progress and custom profiles are saved on the device. Nothing is uploaded.

## 30-note preset (UNVERIFIED)

| Setting | Starting value | Basis |
| --- | --- | --- |
| Pitches | 53 55 60 62 64 65 67, 69–89 (every semitone), 91 93 | [Music Box Maniacs](https://musicboxmaniacs.com/news/music_box_guide) "real notes", F3–A6; same names in the same order on the family's card, low notes on the left with the arrow up. [punchbox](https://github.com/psav/punchbox) has the same pattern exactly 7 semitones higher |
| Strip width / lane spacing | 70 mm / 2 mm | Search summary of an Instructable; the photo's proportions agree |
| Edge to first lane | 6 mm | Calculated for centred lanes; the photo agrees to within about 0.6 mm |
| Minimum repeat | 8 mm | [mitxela](https://mitxela.com/musicbox) "somewhere around 8mm"; punchbox uses 5 |
| Hole diameter | 2 mm | Placeholder, no source |
| Grid | Solid line every 8 mm, dashed halfway | Measured from the photo, taking lanes as 2 mm |
| Card feed | 8 mm per beat, up to 16 if repeats need it | One solid grid line per beat |

The scale has gaps, so fitting uses the list and never a min/max range. The app says “Sizes not checked
yet” until the user confirms the profile.

**Check on the real box:** strip width; first-to-last lane distance; edge to first lane; hole size;
which edge is the low note with the strip fed in; lowest and highest sounding notes (tuner app);
closest repeat that still sounds.

## Status

All MVP features are built. What's left is checking the box measurements above with the test card.

## Tests that matter most

- JSON: malformed, wrong version, out-of-range values, null tempo, fractional beats, warnings.
- MIDI: multiple tracks, several channels in one track, tempo changes, export then re-import.
- Fit: gaps in the low end, ties broken by smaller shift, nothing playable, empty selection.
- Conflicts: just under, at and over the minimum distance; two tracks sharing a note.
- PDF: page size and hole centres read back in mm; notes near page joins.
