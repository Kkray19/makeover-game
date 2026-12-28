# Decisions

One line per default I picked, with the reason.

## Setup
- `docs/BRIEF.md` holds "The game", "Tech" and "Milestones" (not just up to Milestones). A session picking this up cold needs the milestone list.
- `CLAUDE.md` is the "How to work" section verbatim, under a one-line project header. Commands and layout live in `README.md`, not `CLAUDE.md`.
- The working name stays `makeover-game` for the repo and folder. Renaming a repo later is cheap.
- npm for packages. It ships with Node and keeps the later Capacitor step simple.
- TypeScript 6.0.3, not 7.x. `typescript-eslint` supports TypeScript below 6.1, and forcing a peer mismatch would make lint results untrustworthy.
- ESLint enforces the `@author Krish Kowli` header on every source file, config and tests included, so it can't be forgotten.
- Screenshots for pull requests are committed under `docs/screenshots/` and linked from the PR body.
- The repo is public (Krish's choice) so GitHub Pages can host a free test link. Pages serves the built game from the `gh-pages` branch, published by hand, without a workflow file in the repo.
- `.claude/launch.json` is committed so the desktop app's preview can start the dev server.

## Art and rig
- Every layer is SVG built in code from data (skin tone, features, hair type), then rasterized to a texture at the phone's real pixel size (capped at 2x). This keeps full SVG gradients and clips, stays crisp, and keeps texture memory low on iPhone.
- The stage is 900 x 1200 (3:4) logical pixels. All positions come from `src/art/geometry.ts`, never from individual layers.
- Skin tones are hand-tuned colour ramps, not computed by darkening one tone. Automatic darkening goes muddy on deep skin.
- Pimple, pimple-head and eye-bag colours are set per skin tone so the mess reads equally on all five.
- Pimples are drawn bigger than life (13 to 20 px on the stage). At real size they were 3 to 5 px on a phone, too small to read or pop.
- `npm run art:render` uses `@resvg/resvg-js` (dev only) to preview art without a browser. The browser is still the final judge.
- `src/art/layers.test.ts` renders every layer for all five girls and three hair types, and fails on invalid markup or art drawn outside a layer's bounds.
- The resting mouth is almost level (`SMILE_LIFT` in `geometry.ts`), and the bare and painted lips share its outline and parting line, so the lipstick swap under the finger never shows a fringe or a step. The real smile lives in `lipsSmile`.
- The lower lip tapers into the mouth corners and the jaw width follows the face width (round 2). A lower lip that dropped straight from the corners read as a bowl, not a smile, and wide faces looked like a triangle.
- Eye makeup, and any later eye tool, draws from `lidsOf(eye)` in `layers/eyes.ts`: the relaxed lids sit lower than `geo.eyes.*.opening`.
- Faces differ through data: face width, jaw shape and width, chin height and width, eye size, tilt, lid fold, eye spacing, brow arch and thickness, nose width and length, and lip fullness. No girl gets her own drawing code.
- The finished look has its own happy eyes (`eyesHappy`) and smile (`lipsSmile`), because one face shared by both looks made the makeover fall flat (round 3). The player still paints lipstick on the resting mouth (`lipsColor`); when the step finishes, she breaks into her smile. Each girl smiles her own way (`smile` in `src/data/girls.ts`).
- Bad-day props must be able to happen to anyone. Hair gets tangles and escaping hair ties, never a comb or a leaf that only one hair type has.
- Each girl also has her own finished hairstyle as data (`hairStyle`: part side, length, fringe), so two girls with the same hair type never share a haircut.
- `npm run art:render --crop` renders the whole stage and then cuts out the pixels. Cropping with a tighter SVG viewBox crashes resvg when a clipped layer falls outside the crop.
- Texture memory is estimated at 18 to 23 MB for one girl on an iPhone (computed from layer sizes, not measured). Hair textures are sized for the bigger bad-day look, so passing the look to the hair bounds would save memory later.

## The five girls (data in `src/data/girls.ts`)
- Names and one-liners: Poppy (very fair), Tessa (tan white), Hana (Asian), Anika (brown), Imani (Black). Placeholder names, easy to change.
- Hair types: Poppy and Hana straight, Tessa and Anika curly, Imani coily. Hair type is data, so the hair milestone can offer more options per girl.
- The milestone 1 art test showed Anika, with controls to swap skin tone and hair type. Those controls are gone; the gallery at `#gallery` stayed.

## Tools and steps
- Coverage is measured on a small CPU grid over the target shapes only (the pimples, the lips), not the whole canvas. The 85% rule is then exact, fast on a phone and unit-tested without a browser.
- At 85% a step finishes itself over 480 ms. A small spot (a pimple, a nail) pops once 40% of it is covered.
- On touch, the brush sits 30 px above the fingertip so the player can see what they're painting. With a mouse it sits at the cursor.
- The steps run in order. A shade can be changed while its step is on screen, and what is already painted takes the new color.
- Lipstick shade names are original: Cherry Pop, Rosewater, Coral Sunday, Berry Bliss, Plum Velvet, Honey Nude.
- Saves go to `localStorage` with a version number. Finished steps and every choice are saved; a half-painted step is not, because steps take seconds.
- `#gallery` in the app shows every look side by side, for judging the art on a real phone.

## Milestone 2: the full loop
- Only Anika can be picked. The others are on the pick screen marked "Soon". The milestone asks for one girl, and `PLAYABLE` in `src/data/girls.ts` is the one line to change. The step tests already run for all five.
- Every step is a row of data in `src/data/steps.ts`: the layers it adds and removes, the tool, the target, the camera framing. The engine compares the picture before and after a step and paints between them, so most new steps need no engine code.
- Five kinds of touch cover the whole game: paint, pop, place (drag it on), lift (the garage door) and look (just enjoy it).
- The camera zooms in for eyes and lips. It answers the "lips are too small for a finger" problem from the milestone 1 verdict.
- Makeup can be skipped and is then left off, as the brief says. Everywhere else the button says "Do it for me", because the story needs clean hair and a dress.
- There is a back button that undoes one step, and "Start over" in the menu.
- The save is version 2. Saves from the art test open the pick screen, because there was nothing in them to keep.
- A half-done step is not saved. Reloading restarts only that step, and so does turning the phone when the picture has to be redrawn bigger.
- If a later version adds a step in the middle, an older save goes back to the first step it has not done. The steps after it are lost, because they were painted on a picture that has changed.
- Lipstick has six shades, not "one or two options". They came from milestone 1 and were already finished.
- The unibrow and mustache share the tweezers, and both polishes share the brush, so 64 steps use 35 tools.
- The love of her life is called Theo, and his day was worse than hers (`src/data/love.ts`). Easy to change: his name and line are data, and the drawing is one file.
- The date, the drive and the photo are plain web pages with canvases, not the makeover engine. They only move finished pictures, so they stay light.
- "Save the photo" opens the phone's share sheet when the page is on https (the public link). Over the home Wi-Fi address the browser hides that feature, so it downloads instead, and you can also press and hold the photo.
- The photo is 1080 x 1350, before and after on two polaroids. It never leaves the phone unless the player shares it.
- No sound yet. That is milestone 6.
- Eye patches and false lashes wait on a little tray, and jewelry on a card. Without them, black lashes vanished against dark hair and pearls against the pale wall.
- Old nails have their own, longer touch targets for the first two nail steps, because the ragged tips stick out past the filed shape.
- White rings show where to rub, snip or dab. Three reviewers did not always know where to go, and a ring says it faster than a sentence.
- The words on the card say what to do. The jokes moved to the praise line at the top, where they cover nothing.
- Whoever can be played is first and biggest on the pick screen. The brief wants a new order every launch so nobody is always last: that is still true for the others, and for everyone once all five can be played.
- Her lips heal when her face is washed. The cracked bad-day lips sat under all of the makeup before, and a separate lip balm step would have been one step more in a long spa.
- Shampoo changes her wild hair to wet hair under the foam, and rinsing only takes the foam away.
- A haircut keeps her own part. It only changes the ends and the bangs, and each snipped lock falls.
- Her toes match her fingernails, so the toe steps have no choices.
- The droplets from the setting spray are gone at the reveal. On the small figure and in the photo they looked like spots.
- "Play again" and "Start over" ask first, and a new screen ignores taps for a moment, so a double tap never skips a step, the date or the photo.
- She has three poses: standing, at the wheel, and seeing Theo.
