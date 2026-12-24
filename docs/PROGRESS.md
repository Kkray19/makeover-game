# Progress

Read `docs/BRIEF.md` first. Update this file before every push.

## Done
- Repo (public since December 23, 2026), docs, rules, decisions.
- Toolchain: TypeScript 6 (strict), Vite 8, React 19, PixiJS 8, Vitest 5, ESLint 10 with an `@author` header rule. `npm run check` runs typecheck, lint and tests.
- Rig contract (`src/art/`): geometry from `Features`, layer registry and z order, hand-tuned skin ramps for all five tones, three hair modules, a headless PNG preview (`npm run art:render`) and an art gate test that checks every layer for every girl.
- Engine: pure coverage grid (85% rule, per-pimple regions), step state machine, versioned on-device save. All unit tested.
- Pixi stage: layers rasterized to textures at the phone's pixel size, "before"/"after" reveal through a painted mask, brush lifted above the fingertip on touch, pimples pop, steps finish themselves at 85%.
- Screens: the playable art test (pimple remover, then lipstick, then a finished-look toggle, art-test controls for skin tone and hair type) and `#gallery`.

## In progress
- **Milestone 1: Art test** on branch `milestone-1-art-test` (draft PR into `main`, not merged).
  - Round 1 art is in and committed; blind critics scored it 5 to 7 out of 10, none shippable (`docs/ART_CRITIQUE_ROUND1.md`).
  - Shared fixes already in: smile in the lip outline, calmer iris, eye-spacing and brow-arch features, more varied faces, smooth jaw and ear, crop-safe preview.
  - **Art round 2, partly done** (started December 23, 2026, on a Windows PC). Finished and pushed: face and body, eyes and brows, mouth and tools. The three hair artists (`hair/straight.ts`, `curly.ts`, `coily.ts`) were cut off when the app closed that night; their work so far is pushed and passes `npm run check`, but is not final. The shared face geometry then got a real smile, a softer jaw and more distinct noses. Still to do: finish the three hair files, then the three blind critics. See `docs/HANDOFF.md`.
  - Fixed `npm run art:render --crop`: it copied the whole image once per output row and could take up to 30 GB of memory per run, which is the likely cause of the two Mac crashes. Same output, 2 s instead of 14 s.

## Next
- Follow `docs/HANDOFF.md`: run art round 2, re-test both tools, final screenshots, art verdict. Then show Krish milestone 1, give the verdict, and wait for the go-ahead before milestone 2 (one tiny full loop).

## Open questions
- None. (The public test link is live: https://kkray19.github.io/makeover-game/. It shows round 1 art and is updated by hand, see `docs/HANDOFF.md`.)

## Known gaps / not verified
- iOS Safari: the iOS Simulator on the dev Mac hung at boot, so the art and touch were only checked in a desktop browser at iPhone size. Check on a real phone.
- Texture memory is estimated at 18 to 23 MB on an iPhone for one girl (see `docs/DECISIONS.md`); not yet measured on a device.
- Sound and haptics are milestone 6.
