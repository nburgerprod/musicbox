<img src="public/icons/icon.svg" width="64" height="64" alt="">

# Music Box Maker

Turns a MIDI file, or sheet music transcribed by an AI, into a card you can print, punch and play on
a hand-cranked 30-note music box. Made for people who don't read music.

It runs entirely in the browser. Nothing is uploaded, and work in progress is saved on the device.

## How it works

1. **Bring a tune.** Open a MIDI or JSON file, or copy the transcription prompt, give it to any AI
   chat with a photo of the music, and paste the answer back.
2. **Choose tracks.** Tick the ones you want, and optionally use only part of the tune.
3. **Check the fit.** The app picks the pitch where most notes are playable and shows the rest as
   problems with one-click fixes. The import itself is never changed, and everything can be undone.
4. **Listen**, switching between the original and the music box version.
5. **Print** the card at true size, or download the converted MIDI.

Shortcuts: Space plays. With a note selected, ←/→ choose another, ↑/↓ change its pitch, Delete leaves
it out. Ctrl+Z undoes.

## Check your box first

The note order, grid and margins come from a photo of the real card, assuming lanes 2 mm apart. The
absolute sizes are **not yet verified**, and hole size and closest repeat are estimates. Open
*30-note music box* → *Download test card*, print at 100%, compare it with a blank card, then punch
and play it. Adjust any numbers there and tick “I've checked these”.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # core logic, including hole positions read back from the PDF
npm run e2e        # the whole app in a browser (first: npx playwright install chromium)
npm run build      # typecheck and build into dist/
npm run icons      # rebuild PNG icons from public/icons/icon.svg
```

The workflow in `.github/workflows` tests, builds and publishes every push to `main`. In the
repository, set **Settings → Pages → Source** to **GitHub Actions**.

## Code map

| Path | What it does |
| --- | --- |
| `src/core/midi.ts`, `parseJson.ts` | Read MIDI and JSON into one `Song`; write MIDI |
| `src/core/arrange.ts` | Best transposition, octave folding, edits, repeat conflicts, card feed |
| `src/core/layout.ts` | Hole positions, strips, joins and pages, in mm |
| `src/core/pdf.ts` | Small vector PDF writer |
| `src/core/profiles.ts` | The 30-note box, and checks for custom ones |
| `src/ui/` | React screens; `Roll.tsx` is the piano roll |
| `src/audio.ts` | Synthesised playback |
