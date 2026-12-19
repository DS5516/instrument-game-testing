# Instrument Testing Versions

## Free and Pro membership simulation

- Added a plan comparison, device profile, membership controls and Pro Teacher. The simulation costs $0. Free Play, the beginner guide, sheet tools and Rhythm Mode remain available to everyone.
- Completed rhythm games save the most recent hit count, misses and combo per instrument in existing browser progress. The teacher uses those figures with the selected goal and level. Conversation context lasts until the lesson is cleared or the page closes.
- On static hosting, Pro uses the built-in coach. To enable online answers, deploy the Node function at `/api/teacher` on Vercel. Set `MEMBERSHIP_SECRET` to an independent, randomly generated server secret of at least 32 characters and set `OPENAI_API_KEY` in the server environment, then redeploy. `OPENAI_MODEL` is optional. Never commit these values. Verify that GET `/api/teacher` returns `configured: true` and `live: true`. Activate the simulated plan on that deployment.
- A simulated upgrade is open to everyone. The signed cookie lasts 30 days. The request throttle is per server instance. Use a provider spending limit and a shared deployment rate limit before opening model access to a large audience.

## Beginner teaching guide — context, fingering and clarification (2026-12-06)

- Replace nearest-word lesson selection with a bounded request interpreter that combines the requested task, instrument, real/virtual context, note, accidental and octave. Respect explicit context negation and ask for missing details; do not claim general-purpose language understanding or a diagnosis.
- Add sourced basic Boehm clarinet and concert-flute fingerings, piano key/hand guidance, standard-tuning guitar positions, first-position violin guidance and drum sticking. Distinguish written and sounding clarinet/guitar pitches and the real clarinet register vent from the game's octave shortcut. Unsupported notes, alternate systems and advanced requests receive an explicit uncertainty response.
- Retain reviewed theory and all six computer-control guides. Calculate specific dotted/rest/triplet durations, major/minor note spellings and common meters. Keep acoustic technique separate from browser-audio troubleshooting, and prioritize rest/help advice for practice discomfort without misreading explicitly negated symptoms.
- Put the question before the selectors on both AI pages, compact the Guide heading, add an optional real/game context selector, and show answer-reference links. Melody generation, score editing, playback, Free Play and Rhythm Mode remain intact.
- Passed 203 automated tests: 70 distinct beginner question cases (including unfamiliar wording), 30 discomfort variants across six instruments, every supported woodwind fingering/pitch pair, agreement between advanced clarinet shortcuts and game mappings, both pages' submit/context/reference behavior, melody generation, and the existing notation/audio/rhythm regression suite. JavaScript syntax and Git whitespace checks passed. DOM tests use a simulated document; no visual browser, mobile-device or audible playback result is claimed.
- References are linked in answers: [Woodwind Fingering Guide](https://www.wfg.woodwind.org/), [Yamaha Musical Instrument Guide](https://www.yamaha.com/en/musical_instrument_guide/), [MusicTheory.net](https://www.musictheory.net/lessons), and [BAPAM](https://www.bapam.org.uk/return-to-play/). BRIEF.md and NOTES.md were not found in the project or its parent project folders.

## AI practice-health answers and visible Melody Maker questions (2026-12-06)

- Route practice pain, soreness, strain and discomfort to stop-and-rest advice before the ordinary lesson classifier and broad unsafe-request filter. Cover paraphrased questions, recommend regular breaks and appropriate help from a parent, teacher or healthcare professional, and hide the Free Play prompt for these answers.
- Move the Melody Maker question form above the composition controls, with a responsive question-and-answer layout. Both AI pages load the same updated guide. Existing melody generation, playback and editor links remain intact.
- Advice references: [BAPAM returning to playing](https://www.bapam.org.uk/return-to-play/) and [AOSSM overuse injuries in instrumentalists](https://www.sportsmed.org/overuse-injuries-in-instrumentalists). The guide does not diagnose injuries.
- Passed 126 automated tests, including 30 discomfort phrasings across six instruments, both pages' actual submit handlers in a simulated DOM, normal lessons/theory/audio questions, and 120 melody generation configurations. Existing notation, audio lifecycle and Rhythm Mode regression tests passed. JavaScript syntax and Git whitespace checks passed.
- Interactive browser verification was attempted but stopped by the computer-use URL validation guard. No visual, mobile-device or audible playback test is claimed for this round. BRIEF.md and NOTES.md were not present in the project or its parent project folders.

## 0.8.5 — Score layout and entry, round 10 — Score and playback synchronization (2026-12-05)

- Use engraved note fragments to space the editor, preview, and printed score. Keep the original notes and markings in saved compositions.
- Keep playback and saved Rhythm Mode charts running through the final written bar. Release notes at repeat jumps and keep automatic rests silent.
- Passed 115 automated checks, including dense note placement, save and reopen, implicit rests, repeat timing, and custom Rhythm Mode charts. Live browser rendering and audible playback could not be verified in this environment.

## Score layout and entry, round 9 — Notation alignment (2026-12-05)

- Align beams with chord stems and start or end ties and slurs at their actual heads. Give crowded accidentals and dots separate positions shared by the preview and score.
- Passed 112 automated checks, including beam and stem alignment, chord accidentals and dots, and link endpoints.

## Score layout and entry, round 8 — Follow the playing measure (2026-12-05)

- Follow the current measure across wrapped rows and wide bars. Bring the score into view when playback starts, give manual scrolling priority, respect reduced motion, and keep the cursor inside the final bar.
- Passed 110 automated checks, including horizontal and vertical following, manual scrolling, reduced motion, and the final-bar hold.

## Score layout and entry, round 7 — Score zoom (2026-12-05)

- Put zoom controls next to the score. The slider and step buttons share a 50–150% range, redraw once per frame, and keep the viewed beat centered when systems reflow.
- Passed 109 automated checks, including coalesced zoom changes, viewport anchoring, reset, and print layout independence.

## Score layout and entry, round 6 — Playable piano entry (2026-12-05)

- Add an optional octave of piano keys below the score. Each key adds the pitch, uses the current note value, and briefly previews it with the piano engine. The written accidental follows the score when possible.
- Passed 108 automated checks, including exact chromatic pitches, Undo, mocked piano audio, and cancellation when the piano closes or the score stops.

## Score layout and entry, round 5 — Duration and octave shortcuts (2026-12-05)

- Use 1–6 for note values from whole through thirty-second and Up or Down for written octaves. Show the entry octave beside the notation tools.
- Passed 106 automated checks, including toolbar state, clef-specific defaults, octave limits, and reset on opening or starting a score.

## Score layout and entry, round 4 — Letter-key note entry (2026-12-05)

- Enter C through B with the computer keyboard. Entry follows the selected voice, notation tools, and available beats, and participates in Undo and Redo.
- Passed 104 automated checks, including key signatures, intentional accidentals, entry from a selected measure, and key isolation from form fields and other screens.

## Score layout and entry, round 3 — Automatic rests (2026-12-05)

- Show rests in unoccupied portions of written measures, including full-bar rests for empty measures within the score. Preserve authored rests and leave the spare editing measure blank.
- Passed 101 automated checks, including compound meter, chords, multiple voices, sustained notes across barlines, and read-only score rests.

## Score layout and entry, round 2 — Compact score spacing (2026-12-05)

- Keep an extra writable bar at the end of the score, end partial rows at their last bar, and omit the editor's spare bars from print. Tighten the spacing above the score.
- Passed 97 automated checks, including blank-area hit testing, print measure counts, and readable note labels at a system edge.

## Score layout and entry, round 1 — Multiple measures per staff (2026-12-05)

- Fit up to four measures on each system and give crowded beats additional space. Drawing, previewing, dragging, and clicking share the same beat coordinates.
- Passed 96 automated checks, including wrapped treble and bass layout and forward and inverse positions for dense passages.

## 0.8.4 — Measure and playback improvements, round 7 — Playback from a selection (2026-12-05)

- Add separate Play from note and Play from measure actions. The score can start from a chord, rest, or tied continuation, using the selected position's tempo and first occurrence through repeats.
- Pause and Resume keep the current position; Restart returns to the beginning. Show measure capacity in the time signature's written note units.
- Tested note and measure starts, tied continuation timing and highlighting, silent rest starts, tempo changes, repeats, and compound meter totals.

## Measure and playback improvements, round 6 — White paper (2026-12-05)

- Add a White paper switch beside the staff. It changes the score colors only, leaves notes and geometry in place, and saves the choice separately from the composition.
- Tested toggling, preference reload, New sheet, and independent print rendering.

## Measure and playback improvements, round 5 — Notation toolbar (2026-12-05)

- Group note values, augmentation dots, accidentals, and rests into labeled symbol controls. Place Tie, Slur, and Clear links beside the existing editing buttons.
- Connect the toolbar to the same notation settings and undo history. Selection restores the visible states, and rest entry disables accidentals.
- Tested symbol input, toolbar selection state, rest input, and existing notation and layout behavior.

## Measure and playback improvements, round 4 — Staff spacing (2026-12-05)

- Reduce the standard staff height and remove the unused space before the first measure in common keys. Keep room for ledger notes and chord accidentals.
- Make the editor heading more compact, start the adjustable score zoom at 85%, and keep note labels inside the score near the right edge.
- Tested wrapped layout, ledger placement, time signatures with accidentals, and clipped-label cases with the SVG harness.

## Measure and playback improvements, round 3 — Instrument samples (2026-12-05)

- Replaced the missing piano A0 file with the matching Salamander recording and added credit. Removed three invalid guitar sample URLs while keeping their pitches playable.
- Use the pitch ratio for nearby loaded recordings and a tone at the requested pitch when a recording is missing or too far away. This applies to direct play, score playback, and backing notes.
- Checked all 116 original URLs with ranged GET requests. Four returned 404. All 113 resulting URLs returned valid audio headers and allowed requests from GitHub Pages. Automated checks covered A0 selection, pitch ratios, and fallback. Listening in a live browser was not verified.

## Measure and playback improvements, round 2 — Beat counter (2026-12-05)

- Show the beats occupied in each voice for the current measure. Chords count once and notes crossing a barline contribute only the portion inside that measure.
- Selecting a note follows its measure. Click or keyboard-activate a measure number to inspect that measure directly.
- Tested a two-voice score with a held chord, a duration edit, Undo, and measure selection.

## Measure and playback improvements, round 1 — Measure lengths (2026-12-05)

- Reject overlaps within the same voice when adding or changing a note. Chords still share a beat and duration, and independent voices can overlap. Empty beats remain available for later entry.
- Engrave held notes as tied fragments at barlines and split crossing rests without adding ties. Keep the original saved duration and one continuous playback attack, with highlighting following the visible fragment.
- Added automated regressions for cross-bar ties and rests, playback through the split, and overlap checks across bars and voices.

## Sheet creator repair, round 6 — Editor layout and regression checks (2026-11-21)

- Put note entry and playback above the staff and move optional notation below it so expanded options leave the playing surface in place.
- Add tooltips and visible focus and rest selection. Use the same SVG drawing for ghost and committed noteheads, rests, ledger lines, accidentals, and dots.
- Verified 76 automated tests, including all six Rhythm Mode instrument mappings, a score loaded into Rhythm Mode, and keyboard input after returning to Free Play piano. Live mouse, browser zoom, audible playback, and PDF rendering were unavailable.

## Sheet creator repair, round 5 — Local saves, MusicXML, and printing (2026-11-21)

- Discard stale imports after opening or editing a different score. Keep unrecognized legacy records and refuse to overwrite unreadable local saved data.
- Preserve multiple MusicXML slurs, tie numbering across serialized voices, chord-member marks, accidental carry, hairpin and tempo offsets, and double-dotted tempo values. Fall back to standard notation when optional imported metadata is invalid.
- Build print systems from the score at a fixed paper layout rather than cloning the zoomed screen. Display errors when file reading or printing is unavailable.
- Tested the import race, unreadable files and storage, print system construction, and MusicXML round trips, including metadata-free details. Actual browser print output was unavailable.

## Sheet creator repair, round 4 — Playback (2026-11-21)

- Skip expired notes if a browser timer is late. Keep percussion in the session until its source ends so Pause and Stop release ringing sounds. Schedule pitched releases on the audio clock.
- Match highlights and the note readout to articulation gates, follow repeated blank measures with the cursor, and keep short samples sustaining for long wind or violin notes.
- Use a bounded sample wait, clear queued playback on restart, and play one deterministic voice at a time on flute and clarinet.
- Added simulated timing tests for stale timers, percussion stop, staccato, ties, and silent rests, plus pure tests for sustained sample boundaries and monophonic playback.

## Sheet creator repair, round 3 — Notation (2026-11-21)

- Recover written triplet values from older saved durations and group triplets by onset so a chord does not split the bracket.
- Anchor beams beyond every chord head. Resolve simultaneous accidentals without depending on insertion order, and prevent invalid ties from taking precedence over valid ones.
- Added calculation and SVG tests for legacy triplets, tuplets with chords, beam height, accidental carry, and tie validity.

## Sheet creator repair, round 2 — Editing and dragging (2026-11-21)

- Capture drags on the stable SVG and consume the release click so moving a note cannot create a duplicate. Keep the grab offset, selection, and keyboard focus usable through redraws and canceled gestures.
- Keep copied pitches and accidental spellings across clef changes. Paste at a free position in the same voice, preserve measure markings when erasing an anchor note, and refresh the readout after a duration edit.
- Added tests for drag release and cancellation, keyboard focus, pasted pitch and timing, repeat marks, and the edit readout.

## Sheet creator repair, round 1 — Staff geometry (2026-11-21)

- Use the SVG's rendered layout for hit testing, the ghost note, and the playback cursor. A resize could previously change the number of measures computed by input before the visible SVG reflowed.
- Preserve staff height and pitch range while editing a score with ledger notes. Refresh the ghost after scrolling and hide it when entry would be rejected.
- Added regression coverage for a resize arriving before redraw and for ledger note entry and removal. Geometry tests cover 100%, 125%, and 150% simulated SVG scaling in both clefs.

## 0.8.0 — Round 5: score layout, playback, and export (2026-11-21)

- Added staff wrapping, measure numbers, zoom, selectable snap grids, note labels, an eraser, and undo and redo shortcuts. Horizontal moves respect rhythm within each voice. Changing clefs preserves written pitch.
- Added chord entry, two independent voices, additional meters, repeat barlines, and first and second endings.
- Added a moving playback cursor and repeat-aware playback. Transport stop and pause clear scheduled events and active voices.
- Added MusicXML import and export for supported single-part scores, plus a print layout for printing or saving as PDF through the browser. Import creates a new composition, and hitting the local save limit preserves existing projects.
- Node tests and a simulated editor run cover wrapped placement, clefs, chord and voice input, markup saving, repeat timing, cursor updates, release, and MusicXML interchange. Browser interaction, live audio, and printed PDF output remain unverified.

## 0.7.0 — Round 4: articulation, dynamics, and tuplets (2026-11-21)

- Added staccato, tenuto, accent, marcato, and fermata symbols and playback effects.
- Added written dynamics, crescendo and diminuendo hairpins, and local tempo markings.
- Added triplet placement, grouping, and playback at two-thirds of the written length.
- Tested triplet duration and grouping, articulation output, dynamic gain interpolation, and the playback clock across tempo changes and fermatas.

## 0.6.0 — Round 3: beams, ties, and slurs (2026-11-21)

- Added automatic meter-based beams, including secondary beams for sixteenths and explicit join or break controls.
- Added ties and slurs between selected notes. A tie across a barline preserves the held pitch and plays the chain with one attack.
- Added an explicit Apply to selected action so choosing the next note value preserves the existing note.
- Tested grouping in 4/4 and 6/8, beam and curve output, and cross-bar ties including inherited accidentals. A simulated DOM also covered mixed-duration entry, 32nd-note flags, and saving and reopening.

## 0.5.0 — Round 2: dotted and thirty-second notes (2026-11-21)

- Added thirty-second notes and rests and zero, one, or two augmentation dots. Written symbols retain their base shape while duration changes by the exact dot multiplier.
- Spaced the staff to make shorter notes easier to place. Snapping also recognizes nearby note endings between regular grid positions.
- Removed the sheet player's minimum 90 ms note length so short notes end at their written duration.
- Node tests cover each duration, flag counts, compatibility with duration-only notes, and the finer placement grid.

## 0.4.0 — Staff placement regression round (2026-11-21)

- Consolidated pointer-to-staff pitch snapping so placement and vertical dragging use the same SVG-coordinate step conversion.
- Recalculate a dragged note from the pointer-up location before committing, preventing the last pointer position from being lost.
- Centralized ledger-line step generation and used it for rendering; reduced dense-label collisions by showing pitch labels only on hovered or selected notes while retaining every note's accessible label.
- Added automated regression tests for all nine treble and bass staff line/space pitches, ledger pitches, transformed SVG coordinates, and drag release placement.
- Tested with Node's built-in test runner and JavaScript syntax check. Browser interaction testing was not available in this environment.
- Reason: complete the requested placement and dragging round with repeatable coverage before adding notation features.

## 0.1.0 — Music sheet editor first round (2026-11-14)

- Added a clickable treble/bass staff with whole, half, quarter, eighth, and sixteenth notes, rests, accidentals, key signatures, and 4/4, 3/4, and 6/8 meters.
- Added playback controls with pause, stop, restart, tempo adjustment, note highlighting, and playback through the selected instrument. Clarinet notation displays written pitch and sounds a whole step lower.
- Added local save, open, duplicate, and delete for sheet projects, with undo, redo, copy, paste, and note deletion.
- Kept the existing instrument recorder and its saved recordings available under a collapsed section.
- Preserved the clarinet keyboard note's minimum audible duration so a brief key tap is heard in Free Play and Rhythm Mode.
- Deferred MusicXML, PDF, and MIDI import/export, and advanced notation to later rounds.

## 0.2.0 — Connect recorded and written compositions (2026-11-14)

- Added a visible Create Music navigation tab so the sheet editor and recording tools are reachable from the main game.
- Added Open as sheet for saved recordings. It converts recorded pitches, beat positions, durations, and drum parts into a saved editable sheet while keeping the original recording.
- Added saved sheet projects to Rhythm Mode and made falling notes, lanes, timing, and progress use the composition's actual note pitches and beat positions.
- Applied the sheet's key signature, clef, and time signature when resolving saved notes; converted clarinet written pitches to their concert playback pitch.
- Expanded the staff vertically for high and low notes so imported notes remain visible.
- Reason: connect the existing recorder, notation editor, and rhythm game without replacing their current flows.
- Tested editor navigation, staff note entry, sheet save, custom-song selection and play, recording conversion, clarinet written/concert pitch labeling, syntax, and diff formatting. Browser audio used the built-in fallback because sample files were unavailable in the local test run.

## 0.3.0 — Correct staff note placement (2026-11-15)

- Unified staff, note, ledger-line, and beat positions around shared SVG geometry and screen-to-SVG coordinate conversion.
- Removed the 30-unit staff jump caused by adding a note on the top line; the staff now stays fixed through the regular staff range and only expands when ledger space is needed.
- Clicking a notehead selects it, while clicking its stem or ledger line places a note at that exact staff position.
- Added a pitch preview before placement and vertical drag editing for existing noteheads.
- Added asset version tags so browsers request the updated editor styles and script.
- Tested all nine treble lines/spaces, bass top and bottom lines, treble A5 and bass E2 ledger positions, scroll and phone-width placement, preview visibility, stem clicks, note dragging, JavaScript syntax, and browser console errors. Browser zoom was not separately automated.
- Reason: stop staff reflow and broad note hit areas from making clicks appear to land on the wrong pitch before adding further notation tools.

## 0.0.1 — Existing game

- Starting point: six virtual instruments, Free Play, Rhythm Mode, Song Library, and recorded-song storage.
