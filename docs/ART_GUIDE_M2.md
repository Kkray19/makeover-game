# Art guide, milestone 2

Read `ART_GUIDE.md` first: the look, the rules for every layer, and why she is always a grown woman. This page adds what milestone 2 needs.

## How a step becomes a picture
`src/data/steps.ts` lists every step in play order. A step names the layers it **adds** and **removes**. While the player rubs, the engine shows the old picture outside the painted area and the new picture inside it. So:

- A layer must look right **on top of everything that is on screen at that step**, and right again when half of it is showing.
- Two layers that swap (messy brow, plucked brow) must sit in the same place, so nothing jumps.
- Most of these layers are seen for a few seconds by a thumb. One clear idea per layer, readable at phone size, beats fine detail.
- Every visible change must be **obvious at phone size** (the stage is about 350 px wide on a phone). A step that changes nothing feels broken.

## Layer rules, on top of the old ones
- `uses: (ctx) => ...` returns everything the player can change that alters the drawing (`c.lipstick`, `c.nails`, `c.outfit`...). The game redraws a layer only when this changes. `src/art/scenes.test.ts` fails if something is missing.
- `detail` is the sharpness multiplier for layers seen zoomed in (eyes and lips use about 2). Leave big layers at 1.
- Scenes other than the face use the same 900 x 1200 stage. Everything that depends on her uses `ctx.skin`, `ctx.hair`, `ctx.robe`. It must work for all five girls.
- Budget: about 60 KB of markup per layer, 100 KB for a full background.
- She wears the spa robe until she is dressed. No underwear scenes, no cleavage, no pin-up poses.

## Light and colour
Light from the upper left. Lilac room, mint and gold accents, warm cream robe. Shadows are warm or lilac, never grey. No hard outlines.

## Previews
```bash
npm run art:render -- --before arms-shave --out x.png      # the scene as that step starts
npm run art:render -- --after arms-shave --out x.png       # once it is done
npm run art:render -- --after outfit --choice outfit=picnic-pop --out x.png
npm run art:render -- --sheet steps --scene hands --out x.png   # a scene after each of its steps
npm run art:render -- --sheet tools --layers razor,shave-foam --out x.png
```
`--girl`, `--layers`, `--crop x,y,w,h` and `--width` work with `--before` and `--after`.
