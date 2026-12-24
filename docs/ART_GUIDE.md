# Art guide

How the character art is built, what it should look like, and the rules every layer follows.
Read `docs/BRIEF.md` first. The art "makes or breaks this game": the bar is a shipping mobile
makeover game, not a programmer-art demo.

## The look

**Soft, shaded, cute cartoon, drawn for adults.** Think polished modern mobile avatar art:

- Smooth shapes built from bezier curves. No hard black outlines. Where a line helps (lash line,
  brow hairs, lip parting, hair strands) use a darker tone of the colour it sits on.
- Volume comes from gradients: linear and radial, 3 to 4 tones per surface plus one highlight.
  Shadows are warm and slightly saturated, never grey or muddy. Highlights are soft, never white blobs.
- Big, glossy, expressive eyes: layered iris (gradient ring, darker limbus, pupil), two catchlights,
  a confident upper lash line with a small flick, a visible lid crease.
- Fuller lips with a clear cupid's bow, a soft inner shadow and one crisp gloss highlight.
- A deliberately minimal nose: a soft shadow on one side, a tiny highlight, small nostril hints.
- Hair is the star: layered clumps in 3 to 4 values, thin strand lines, one shine band.
- Charming and funny. The mess is a bad day, not an insult. Draw it with affection.

**She is an adult woman in her twenties.** Cute must not become childlike:

- Eyes stay at the size in `geo.eyes` (about 100 by 84 px). Do not enlarge them.
- Define cheekbones and jaw with shading. No baby-round cheeks, no oversized forehead.
- Lips are full, lashes are long, brows are shaped (finished look), the neck is long.
- Wholesome, not sexualised: spa robe, neutral-to-pleasant expression, no cleavage, no pin-up poses.

**All five girls get equal care.** Skin tone, features and hair type are data. Never fork code per
girl. Colours come only from the `ArtContext` tokens (`skin.*`, `hair.*`, `eye`, `robe`, `makeup`,
`lipstick`) and tints derived with `mix` / `lighten` / `darken` from `art/color.ts`. Hard-code only
neutrals (white, near-black) and decorative background colours. Check every layer on the lightest
tone (`very-fair`) and the deepest (`black`): blemishes, eye bags, shine and blush must read on both.
The joke is the bad day. It is never her skin tone or her features.

**The mess is the same on all five:** wild hair, a thick unibrow, a fuzzy mustache, pimples
everywhere, eye bags. Same comic design, coloured from each girl's own tokens.

## The rig

- Stage: 900 x 1200 px portrait, origin top-left. The face is centred at x = 450.
- `src/art/geometry.ts` turns a girl's `Features` into every anchor: face outline, eyes, brows,
  nose, lips, pimple spots, mustache and unibrow zones, cheeks. **Draw from `ctx.geo`. Do not
  hard-code positions** (faces differ slightly per girl). "left" and "right" are the viewer's side.
- A layer is `{ id, z, bounds(ctx), build(ctx) }`. `build` returns inner SVG markup in stage
  coordinates, with no `<svg>` wrapper. `bounds` is the region it draws in: **tight, with padding**
  (blur and strokes included). Anything drawn outside `bounds` is clipped in the game. The test
  `src/art/layers.test.ts` fails if it is.
- Layers are rasterized one by one to textures and stacked, so each must work on its own on a
  transparent background and must not assume what is under it beyond the geometry.
- Every SVG id (gradients, clipPaths, masks, filters) must come from `sid(ctx, layerName, name)` so
  layers composed into one document never collide. `src/art/validate.ts` rejects duplicate or
  dangling ids, `<text>`, `<image>`, `<foreignObject>`, `<style>`, scripts, and NaN.
- Safe SVG: paths, shapes, gradients, clipPath, opacity, `fill-opacity`, `stroke-linecap`. Use
  `<filter>` / `feGaussianBlur` sparingly and give it an explicit region. Avoid `mix-blend-mode`
  and `mask` where a gradient will do (iOS Safari rasterizes them slowly or differently).
- Budget: a layer's markup stays under about 80 KB and a few hundred elements. The textures live in
  an iPhone's memory.

### Layers, z order and looks

| z | id | in the messy look | in the finished look |
|---|----|---|---|
| 0 | `bg` | yes | yes |
| 10 / 11 | `hairBackWild` / `hairBackStyled` | wild | styled |
| 20 | `skin` (face, ears, neck) | yes | yes |
| 22 | `nose` | yes | yes |
| 25 | `body` (shoulders, spa robe) | yes | yes |
| 30 / 32 / 34 | `contour` / `blush` / `highlight` | no | yes |
| 40 | `eyebags` | yes | no |
| 45 | `pimples` (tool target) | yes | no |
| 47 | `mustache` | yes | no |
| 50 / 58 / 60 | `eyeshadow` / `eyeliner` / `lashes` | no | yes |
| 55 | `eyes` | yes | yes |
| 62 / 63 | `browsMessy` / `browsClean` | unibrow | groomed |
| 70 | `lipsBare` (tool "before") | chapped, dull | no |
| 72 / 74 | `lipsColor` / `lipsShine` (tool "after") | no | lipstick + gloss |
| 80 / 81 | `hairFrontWild` / `hairFrontStyled` | wild | styled |

Tools reveal an "after" layer over a "before" layer through a painted mask:

- **Pimple remover:** before = `pimples`, after = nothing. The target is the circles in `geo.pimples`.
- **Lipstick:** before = `lipsBare`, after = `lipsColor` + `lipsShine`. The target is `geo.mouth.whole`.
  `lipsColor` must fully cover the same outline as `lipsBare` so the swap is clean, and it takes its
  colour from `ctx.lipstick` (any shade must look good: derive light and dark tones from it).

### Hair

Each hair type (`straight`, `curly`, `coily`) is a `HairModule` in `src/art/layers/hair/`. It draws
`back` and `front`, each for `'wild'` and `'styled'`. Back and front together must read as ONE
hairstyle. The three types share one head, so they must all fit `geo` and the same neck and robe.

- `hairBack*` sits behind the head and body: the volume and the length behind the shoulders.
- `hairFront*` sits over everything: fringe, face-framing locks, strands falling over shoulders.
  It must leave the face usable: eyes, brows, nose, mouth, and (wild only) every `geo.pimples`
  circle plus the unibrow and mustache zones stay visible.
- `styled` is the finished look: a clearly designed, attractive style for that hair type.
- `wild` is the bad day: bigger, uneven, cowlicks and flyaways, one tangled knot, and one sad
  little hair tie dangling from a strand. Funny, not ugly.
- Draw each type truthfully: straight is sleek with shine bands, curly is defined ringlets with
  shaded inner curls, coily is dense tight coils that form a rounded, textured silhouette with a
  crisp edge. Equal craft for each.

### Tools

`src/art/tools.ts`: the pimple remover and the lipstick, drawn in local space, leaning about
30 degrees with the working tip at the lower left so the finger stays visible. `tip` is the working
point. Cute pastel designs, original, no brands. The lipstick takes its bullet colour from `tint`.

## Making and checking art

```bash
npm run art:render -- --out /path/a.png                      # one girl, messy and finished side by side
npm run art:render -- --girl imani --preset finished --out /path/a.png
npm run art:render -- --sheet tones --out /path/t.png        # all five girls, both looks
npm run art:render -- --sheet hair --girl hana --out /path/h.png   # three hair types on one head
npm run art:render -- --sheet skin-tones --preset finished --out /path/s.png
npm run art:render -- --sheet layers --preset messy --out /path/l.png   # every layer alone
npm run art:render -- --layers eyes,eyeliner --crop 250,430,400,170 --width 1400 --out /path/e.png
npx vitest run src/art          # the art gate (validity, render, bounds)
npx tsc --noEmit && npx eslint src
```

`art:render` uses resvg, which differs slightly from a browser. It is a fast preview; the browser
is the judge. Always look at close-up crops (`--crop`, `--width 1400`) as well as the full face.

## Files, one owner each

Only edit the files you own. Everything under `src/art/geometry.ts`, `types.ts`, `rig.ts`,
`svg.ts`, `color.ts` and `src/data` is shared and locked: if a geometry change would help, say so
in your report instead of editing it.
