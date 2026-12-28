# Progress

Read `docs/BRIEF.md` first. Update this file before every push.

## Where things stand
- **Milestone 1 (art test): finished.** Branch `milestone-1-art-test`, draft pull request into `main`, not merged. Krish chose to build on with this art and leave the final art decision for later.
- **Milestone 2 (one tiny full loop): finished and played from the public link.** Branch `milestone-2-full-loop`, draft pull request stacked on milestone 1. The public link shows it.
- **Now: more options.** The notes from the first play touch milestones 3, 4 and 5, so they are one list: `docs/MORE_OPTIONS_PLAN.md`, seven pieces, one a day. Branch `milestone-3-more-options`, stacked on milestone 2. Take the first piece without a tick.

## What milestone 2 does
- Anika goes from the pick screen to "The End" in 64 short steps: the bad day, spa (face, pimples, unibrow, mustache, eye patches, arms, legs, hair wash), a cut and a color, all of the makeup, nails, toenails, outfit, shoes, bag, jewelry, a car that matches the outfit, the drive, the date and a before-and-after photo to save.
- One or two options per step (six lipsticks). Makeup can be skipped; everywhere else "Do it for me" finishes a step.
- Progress saves on the phone after every step, with a back button and "Start over".
- The other four girls are on the pick screen, marked "Soon".

## How it was checked
- Typecheck, lint and all 1,229 tests pass (step order, coverage maths, saves, every layer for all five girls).
- Two full play-throughs in Chrome with real touches, one per set of options, on a small iPhone size (375 x 667) and a bigger one (390 x 844): all 64 steps, the drive, the date, the photo, play again.
- Awkward players: two fingers, double taps on every button that matters, a drifting thumb on the drive, back in the middle of a step, reload in the middle of a step, turning the phone before, during and between steps, and the phone taking the graphics memory away.
- Skipping all of the makeup, or only the lipstick, still gives a good picture and photo.
- The release build opens in about a third of a second here, and in 1 to 2 seconds with the processor slowed down four times.
- Reviews by people who had not seen it before (AI critics): 6, 6 and 5.5 out of 10 for the first version, then 7 for the look and 7 for fun, with no blockers, after the redraw. The first round's bugs are fixed.

## Next
- The first open piece in `docs/MORE_OPTIONS_PLAN.md`.
- The public test link shows milestone 2 since December 27, 2026 (Krish said yes to that one update), built from `ccc4dc2`. Ask again before the next update.

## Open questions for Krish
- Which art option in `docs/ART_VERDICT.md`? Still open on purpose.

## Known gaps / not verified
- **iPhone Safari and a real iPhone: untested.** Everything was played in Chrome at iPhone size. Look first at soft shadows, foam, eyeshadow and curly hair, which use blur, reuse and clipping that Safari may draw differently.
- Several layers are over the 60 KB markup guide (robe, body, Theo, wet hair, arms, legs). Her head on the full figure is about 500 KB and the picture of her driving about 750 KB. They draw fast on a computer.
- Only Anika's hair was made to change just at the ends when it is cut. Straight and coily hair still change shape all over, which matters once the other girls can be played.
- The toes repeat all seven steps of the fingers, as the brief asks. A critic called that the likeliest place to get bored.
- Texture memory on a phone is not measured.
- Sound and haptics are milestone 6.

## Milestone 1, for the record
- Toolchain: TypeScript 6 (strict), Vite 8, React 19, PixiJS 8, Vitest 5, ESLint 10 with an `@author` header rule. `npm run check` runs typecheck, lint and tests.
- Three rounds of art with blind critics (`docs/ART_CRITIQUE_ROUND1.md`, `ROUND2`, `ROUND3`): 5.5 to 8 out of 10 at the end, none called it shippable. Options are in `docs/ART_VERDICT.md`.
- The public test link was updated on December 24, 2026 (Krish said yes to that one update), built from `3a356f5`.
