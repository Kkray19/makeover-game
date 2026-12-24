# Brief

The spec, verbatim from Krish. Do not edit it without asking.

## The game

You pick a girl who is having a very bad day, give her a full makeover, and send her off to meet the love of her life. Touch first, portrait, cute and funny. Every step is something you do with your finger, not a menu you tap through.

1. **Pick a girl.** Five adult women in their twenties: very fair, tan white, Asian, brown and Black. Give each a name and a one-line personality. All five get equally good art, and hair options drawn for their own hair type, including curls and coils. Shuffle their order on each launch so nobody is always last.
2. **The mess.** Whoever you pick shows up with wild hair, a unibrow, a mustache, pimples everywhere and eye bags. Use the same comic mess on all five. The joke is the bad day, never her skin tone or features.
3. **Spa day.** Wash her face. Remove pimples with a pimple tool. Pluck the unibrow and mustache. Put on eye patches and peel them off. Lather and shave her arms and legs. Wash, condition, rinse and blow out her hair. She wears a spa robe throughout.
4. **Hair.** Cut and length, lots of styles, and lots of color: all-over, highlights, balayage, ombre and face-framing pieces, in natural and fun shades.
5. **Makeup, no steps missing.** Primer, color corrector, foundation, concealer, contour, bronzer, blush, highlighter, setting powder, brows, eyeshadow (primer, base, crease, lid, shimmer), eyeliner, lash curler, mascara, false lashes, lip liner, lipstick, gloss, setting spray. Foundation and concealer shades must properly match all five girls. Any step can be skipped.
6. **Nails, then toenails.** Remove old polish, shape, cuticles, base coat, color, nail art and gems, top coat.
7. **Outfit and matching car.** Dress, top and bottom, shoes, bag and jewelry. Then a car whose color and style match the outfit.
8. **The ending.** She drives off and meets the love of her life. Short, sweet scene, a before-and-after photo to save, "The End", play again.

## Tech
- A web game first, so it runs on any phone from a link: TypeScript (strict), Vite, React for menus, and PixiJS for the makeover canvas. If you find a concrete reason to change this, tell me before you do.
- Finger tools work by painting a mask between a "before" and an "after" layer. A step is done at about 85% coverage, then the rest finishes itself, so nobody hunts for the last pixel.
- One shared character rig with separate layers (skin, brows, eyes, lips, hair back and front, body, hands, feet, clothes). Skin tone, features and hair type are data, not five copies of the code.
- Steps, tools, shades, styles and outfits live in data files, so adding a lipstick means adding a line and an asset.
- Keep it smooth on an iPhone. Progress saves on the device. No accounts, ads, analytics or purchases.
- All art, names and sounds are original. Don't copy another makeover game, and use no real makeup, fashion or car brands.
- An iPhone app comes later by wrapping this with Capacitor. Don't add it yet.

## Milestones
Stop after each one, show me, and wait for my go-ahead.
1. **Art test.** The art makes or breaks this game, so prove it first. Draw one girl close up as layered vector art, in her messy state and her finished state, plus three hair types on the same head. Make two tools work on her: the pimple remover and one lipstick. If you don't think the art looks good enough for a real game, say so plainly and give me options, such as hiring an artist or using generated layers, before you build more.
2. **One tiny full loop.** One girl from the pick screen to "The End", with one or two options per step. This is what Taarini plays first.
3. **Spa and makeup** in full.
4. **Hair** in full.
5. **Nails, outfits, car and ending** in full.
6. **All five girls**, sound, haptics where phones support them, and polish.
