# Art guide, milestone 2

Read `ART_GUIDE.md` first: the look, the rules for every layer, and why she is always a grown woman. This page adds what milestone 2 needs.

## How a step becomes a picture
`src/data/steps.ts` lists every step in play order. A step names the layers it **adds** and **removes**. While the player rubs, the engine shows the old picture outside the painted area and the new picture inside it. So:

- A layer must look right **on top of everything that is on screen at that step**, and right again when half of it is showing.
- Two layers that swap (messy brow, plucked brow) must sit in the same place, so nothing jumps.
- Most of these layers are seen for a few seconds by a thumb. One clear idea per layer, readable at phone size, beats fine detail.
- Every visible change must be **obvious at phone size** (the stage is about 350 px wide on a phone). A step that changes nothing feels broken.

## Steps that work in a special way
- **Shampoo** swaps her wild hair for wet hair with foam on top. **Rinse** only takes the foam off. So the foam and the wet hair must fit each other: no gap of background between them.
- **The haircut** changes the ends, and the bangs if the cut has them. The part and the top stay exactly as they were. Each snip clears the area in `hairLocks` (`src/data/targets.ts`), and the old lock drops out of the picture.
- **Jewelry** waits as `jewelryCard` (the set on a little card, drawn at the size it is shown) and becomes `figJewelry` when it is dropped on her.
- **`figFront`** is whatever of her is in front of her clothes, and it is always on screen. The bag (`figBag`) sits in front of her palm and behind these fingers. Without a bag the hand must look relaxed, with one it must look like it is holding the handle.
- **Her smile** has a pencil line only if `ctx.lined`, and a shine only if `ctx.glossy`. `ctx.lipLiner` is the shade she picked even when she skipped the lipstick.
- **Toes** wear the same polish and art as the fingers.
- **At the wheel** she is drawn by `drivingArt` (`src/game/portraits.ts`): far side of the car, her, near side of the car.
- **`ctx.pose`** is `stand` everywhere except at the wheel (`drive`) and when she sees him (`meet`). In those two her eyes look to our right, and in `meet` she tilts her head and puts a hand on her heart.
- **At the meeting** the screen draws the shadow under her feet, because she walks. The background must not have one for her.

## Layer rules, on top of the old ones
- `uses: (ctx) => ...` returns everything the player can change that alters the drawing (`c.lipstick`, `c.nails`, `c.outfit`...). The game redraws a layer only when this changes. `src/art/scenes.test.ts` fails if something is missing.
- `detail` is the sharpness multiplier for layers seen zoomed in (eyes and lips use about 2). Leave big layers at 1.
- Scenes other than the face use the same 900 x 1200 stage. Everything that depends on her uses `ctx.skin`, `ctx.hair`, `ctx.robe`. It must work for all five girls.
- Never stack strokes that are painted with a gradient: the browser dithers each one the same way, and together they show as a woven grid on her skin. Stack solid colours instead.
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
