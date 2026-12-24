# Art critique, round 1

Three blind critics (art director, representation, technical) judged previews of the round 1 art. Scores are out of 10 (7 = ready to ship in a polished mobile makeover game). None said shippable. Artists rated their own work 7 to 8.

| | appeal | polish | consistency | equal care | adult read | humour | phone read |
|---|---|---|---|---|---|---|---|
| Director | 5 | 6 | 6 | 6 | 8 | 7 | 7 |
| Representation | 5.5 | 6.5 | 7 | 6 | 7 | 6.5 | 7 |
| Technical | 7 | 7 | 7 | 7 | 8 | 7 | 8 |

**Praised:** the eyes and lips, the messy-state comedy, the adult and non-sexualised read, identical bare and coloured lip outlines (clean lipstick swap), rig alignment.

## Defects (round 2 briefs are built from these)
1. **Blocker, all three critics:** the finished face is blank and stern: a flat, slightly downturned mouth and a fixed wide-eyed stare. Fix: lifted mouth corners, upper lid over the top of the iris, raised lower lid, relaxed inner brows.
2. **Major:** five faces looked like one face recoloured. Fix: vary face width, jaw, eye shape and spacing, nose, lips and brow arch; Hana needs her own level lid.
3. **Major, curly styled hair:** stepped crown at the part, flat slabs, ringlets read as rope, grey-beige band at the temples, too similar to the messy look.
4. **Major, straight styled hair:** helmet-like, jagged crown shine, hard part line, ear chopped with a notch. Wild back hair is a flat slab.
5. **Major, coily styled hair:** coils read as screws with dark outlines, cap-like hairline, too little light on the sides. Wild: the knot is invisible at phone size; the joke should come from accidents (stuck comb, scarf, scrunchie).
6. **Major:** eye bags read as bruising on deep tones.
7. **Minor:** blush too big and saturated (sunburn on light skin, brick patch on deep skin); highlight chalky on deep skin; nose shading lopsided and identical on all five; hard contour edge on Imani's cheeks; pimples vanish on the deepest tone at 390 px; Poppy's mustache too pale; a chin pimple sat under the lower lip; inner robe collar shows flat grey patches; strawberry brows vanish on the deepest tone.
8. **Out of scope for milestone 1:** per-girl outfits and richer finished backgrounds (milestone 5).

Round 1 engineering notes still open: pass the look (bad day or finished) to the hair bounds to shrink textures; `feather` and `puff` helpers could move from `skin.ts` to `layers/common.ts`; `radial()` could take a `gradientTransform`.
