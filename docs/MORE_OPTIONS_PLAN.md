# More options: the plan

Notes from the first real play, from the public link, turned into seven pieces of work. **One piece per session, in this order.** Take the first one without a tick, finish it, tick it, push, stop.

## What the player said
- Loved: the spa, the car, holding down to drive. "Do it for me" was used and worked. **Leave these as they are.**
- Makeup: many more options. Blush shades. Different placement for blush, bronzer and concealer. A more blended base.
- Eyes: more options, and different eye colors.
- Lips: liner and lipstick picked apart from each other (a nude liner with a pink lipstick).
- Hair: more styles and more colors.
- Nails: too big for the fingers. More polish, more designs (glitter, rhinestones), toes that differ from the hands.
- Outfits: a section for going-out tops, one for bottoms (shorts, skirts, jeans), long elegant dresses, short club dresses.
- Accessories: cute heels, white sneakers, going-out bags such as a plain black mini bag with a gold chain, dainty necklaces that can be layered, a choice of earrings.
- Let her change the boyfriend's name.

## Rules for every piece
- `CLAUDE.md`, `docs/ART_GUIDE.md` and `docs/ART_GUIDE_M2.md` apply. Her doing it with a finger stays the point: a list of shades never replaces a step.
- Every step keeps "Do it for me" or "Skip".
- Lists live in `src/data/`. Adding a shade stays one line. All names are original, no brands.
- Everything must hold for all five girls, because the tests draw all five. Polish it on Anika, the only one who can be picked.
- Ordinary clothes for a grown woman in her twenties: fun for a night out, never lingerie, nothing see-through.
- A layer that changes with a new choice lists it in `uses`, or it shows a stale picture.
- Whatever she picks has to show everywhere she appears: the close-up, the full figure, the drive, the meeting and the photo.
- Before the tick: types, lint and all tests pass, the steps of that piece are played in Chrome at iPhone size, and the pictures have been looked at.

## The pieces

### [ ] 1. The picker, the lips and his name
The base for everything after it, so it comes first.
- A step can have several lists: `StepDef.choice` becomes `choices: ChoiceKey[]`. Each list has a short label (Shade, Placement). With two or more lists the card shows small tabs.
- The options sit in a row that scrolls sideways: round swatches for colors, small pictures for shapes and clothes, with the name of the picked one. It has to fit 375 x 667 without shrinking her.
- Small pictures come from the art itself (`rasterizeSvg`), drawn when they scroll into view and kept.
- A new kind of step, `wear`, for clothes and hairstyles: she wears what you pick at once, by a tap or by dragging it from the row onto her, and you can keep trying things until you press "Love it". Until the first pick she stands as she was. "Do it for me" picks the first one.
- Lips: a new list `liner` with its own shades, nudes included, used by `lip-liner` only. `ctx.lipLiner` comes from it. About 14 lipsticks and 8 liners. A nude liner under a pink lipstick has to melt into it, not look like a ring. Gloss gets a finish: clear, pink, sparkle, or matte.
- His name: a field before the drive, "Theo" filled in. Trimmed, 14 characters at most, saved on the phone, used at the meeting and on the photo. Text in the field is 16 px or bigger, or an iPhone zooms in.
- Test: the lists, the tabs, a save from the version before this one.

### [ ] 2. Base makeup, blush, bronzer, concealer
Files: `layers/complexion.ts`, `layers/faceMakeup.ts`, `layers/skin.ts`, `data/makeup.ts`, the face targets in `data/targets.ts`.
- About 10 blushes, from soft pink to berry and terracotta, in 4 placements: apples of the cheeks, lifted to the temples, across the nose like sun, draped.
- Bronzer: 3 depths, 3 placements. Concealer: 3 shades, 3 placements (under the eyes, lifted, full). Highlighter: 4 tints.
- The rings follow the placement, so she paints where she chose.
- Blending: no edge between two products anywhere at phone size. Look at every step half done, too.

### [ ] 3. Eyes
Files: `layers/eyes.ts`, `layers/eyeMakeup.ts`, `tools/eyes.ts`, `data/makeup.ts`.
- About 10 palettes, neutrals and brights, in 4 looks: soft wash, smoky, halo, cut crease.
- Liner: 4 shapes (tight, wing, cat eye, graphic) and 5 colors. Lashes: 4 styles.
- A new optional step, "Color contacts", after the brows: drag a lens onto each eye. About 8 eye colors, and her own.

### [ ] 4. Nails and toenails
Files: `scenes/hands.ts`, `scenes/feet.ts`, `tools/nails.ts`, `data/nails.ts`.
- Nails about a quarter narrower and shorter against the finger, set into the skin with a proper cuticle. This is the one part she called ugly, so compare with photos of real manicures.
- Shape at the filing step: short round, square, almond, long.
- About 16 polishes, with cream, glitter and chrome finishes. About 10 designs: French tip, glitter fade, rhinestones, hearts, daisies, stars, swirls, tortoise, bows, plain.
- Toes choose for themselves.
- The new nails on the arms, the full figure, the wheel and the photo.

### [ ] 5. Hair
Files: `layers/hair/*`, `data/hairStyles.ts`, `data/hairColors.ts`, `scenes/figure.ts` (her head).
- About 14 colors, natural and fun, and where they go: all over, ombre, highlights, face-framing.
- About 5 cuts.
- A new `wear` step after the color, "Style it": her curls down, soft waves, sleek and straight, half up, high ponytail, space buns, top knot, braids. Eyes and brows stay free in every one.
- Straight and coily hair still jump when they are cut: fix that here.

### [ ] 6. Clothes
Files: new `src/art/clothes/` (dresses, tops, bottoms, one file each), `scenes/garments.ts`, `scenes/driver.ts`, `data/outfits.ts`.
- One `wear` step with four sections: long dresses (about 4), short dresses (about 5), tops (about 6), bottoms (about 6: jeans, shorts, mini, pleated, satin midi, wide trousers). A dress takes the place of a top and bottom, and the other way round. The two outfits there now stay, Picnic Pop as a top and a skirt.
- Every top goes with every bottom.
- The car still matches: its colors come from what she wears, its style from the mood. **Keep both cars as they are.**
- She sits at the wheel in every one of them.

### [ ] 7. Shoes, bags, jewelry, and the whole game again
Files: `scenes/garments.ts` or new files beside the clothes, `data/outfits.ts`.
- Shoes, about 7: strappy heels, pumps, platform heels, boots, plain white sneakers, and the two there now.
- Bags, about 6: the black mini bag with the gold chain first.
- Jewelry as three lists: a necklace, a second one to layer over it, earrings. Dainty ones first. Each can be left off.
- Then play everything from start to finish with several sets of options, let two reviewers who have not seen it look at the pictures, fix what matters, and make the screenshots for the pull request.
- Ask Krish before updating the public link.

## Log
One line per finished piece: date, what is in it, what is still weak.
