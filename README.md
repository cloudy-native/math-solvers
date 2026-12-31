# Math Solvers — YouTube Shorts (three.js + HyperFrames)

1080×1920, 30 fps. A pen writes out the solution in single-stroke Hershey handwriting.
Each folder in `shorts/` is a self-contained HyperFrames project generated from its `puzzle.json`.

| Short | Length | Puzzle |
|---|---|---|
| 01-powers | 141 s | 8^a + 18^a = 2·27^a |
| 02-doubling | 59 s | 2^x + 2^x = 2^10 |
| 03-roots | 55 s | √9 + √16 = √x |
| 04-two-answers | 53 s | x² = 5x |
| 05-fractions | 58 s | 1/3 + 1/6 = 1/x |
| 06-four-to-eight | 70 s | 4^x = 8 |
| 07-half | 62 s | (1/2)^x = 8 |

```bash
bun install
bun run preview:01 # Studio preview (preview:01 to preview:07)
bun run verify     # check the algebra (needs: pip install sympy)
bun run build      # regenerate every short after editing puzzle.json or shared/
bun run build 03-roots   # just one
```

## House style
Audience: adults who've forgotten some school maths. Always show the working: one move per line,
and a side note with plain numbers whenever a rule is used. Side notes sit in a thought bubble whose first line says why they are there.

Ink: blue = working, green = side note (always in a thought bubble), red = a mistake and nothing else.
The trap row is the actual false statement (never a true one), always with a ringed cross beside it.

Hook: open with the tempting wrong answer ("Hint: it's not 5"), show why it fails, end with a check.

Layout: the challenge equation stays in the top panel for the whole video (drawn from step 1),
with the current step in the strip below it.

## New episode
Make `shorts/08-name/puzzle.json`, then `bun run build`.

- `math` markup: `^{..}`, `\\frac{..}{..}`, `\\sqrt{..}`, `( )` (stretch to fit), `*` = centred dot
- `\\cancel{..}` strikes through at the end of the row, `~` = tick, `!` = ringed cross
- `aside: true`: green side note in a thought bubble; several in a row share one bubble. `"note"` on the first is the line at the top
  of the bubble, e.g. "Say the parts are 7 and 0": always say where the numbers come from. `trap: true`: red "The trap" row; end its `math` with `!`
- `duration`: total seconds; writing speed scales to fit. Leave it out for a comfortable pace
- `kicker` on a step replaces the small label above its caption
- `pause`: seconds after a step. `box`: ring the answer. `seed`: different handwriting wobble
- `verify`: what SymPy should check. `wrong`: pairs that must not be equal (the trap)

## Transformations
Symbols that carry over glide down from the line they came from; the pen only writes what's new.
Tag a symbol with a one-character key, and use the same key further down:

- `@k7` tags one symbol. `@k\\sqrt{..}`, `@k\\frac{..}{..}` and `@k(..)` tag just the sign, not what's inside
- `[k:..]` tags a whole group
- `@{cpd>s}7`: everything tagged c, p and d above flows together into this 7, which is called s from here on
- one source used twice splits in two; a lone `=` follows by itself
- `"cancel": [["mq", "n"]]` on a step: tags m and q collide with n and vanish (03: the root meets the square)

## Effects
Automatic: symbols that cancel, or are struck out top and bottom, go up in smoke; merging symbols sparkle;
the ringed answer gets confetti; ticks ding; a wrong answer shakes the page.

Per step:

- `"dots": 4` draws a 4 x 4 square of dots beside the row; `[7, 2]` is 2 rows of 7. The writing shrinks to make room
- `"lit": 2` colours in 2 of the dots, `"half": true` cuts them in half
- `"side": 3` lights up one side of the square drawn in step 3 (counting from 0)
- `"result": "c"` holds back whatever is tagged c until last, then grows it out of the symbol it came from
- `"stamp": ["m", "tn"]` slams these tags onto the page, one group after another

## Sound
`scratch.wav` is the pen and `effects.wav` everything else, on separate tracks. Both are synthesised in the build.

**Music:** put tracks in `audio/`, name one in `puzzle.json`, then `bun run build`:

    "music": { "file": "math-audio-1.mp3" }

The build measures how loud the track is and sets it to -22 LUFS, just under the effects, however hot it was exported.
It dips under every effect and fades in and out. Optional extras: `"level": -20` (louder), `-25` (quieter),
`"duck": 0` (no dipping), `"start": 30` (skip into the track). A track shorter than the video is crossfaded into itself.

Or let `bun run shuffle-music` deal the tracks out at random, evenly (add names to do only some: `bun run shuffle-music 08-name`).
It writes the choice into `puzzle.json`, so it stays put until you shuffle again. Then build.

**Rendering:** `bun run render 03-roots` writes `renders/03-roots.mp4`, then lifts the whole mix to about -14 LUFS
(YouTube's reference level) without changing its balance. No name renders every short. Extra flags go to HyperFrames.
Exporting from Studio skips that last step, so it comes out quieter.

## Files
- `tools/handwriting.mjs` markup → layout → smoothed, wobbled strokes
- `tools/build.mjs` timing, transformations, music ducking; writes `data.js` and `index.html`
- `tools/sound.mjs` the sound effects. `tools/loudness.mjs` measures, `tools/render.mjs` renders and masters
- `shared/scene.js` pen, paper, ink, smoke, confetti and camera

Don't edit files inside `shorts/*/` other than `puzzle.json`; the build overwrites them.
Glyphs: Hershey Sans 1-stroke (A. V. Hershey, U.S. National Bureau of Standards), via hersheytext.
