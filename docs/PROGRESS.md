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
  - **Art round 2 has not run.** It was started three times and killed by two Mac crashes before any file changed. See `docs/HANDOFF.md` for exactly what to restart and how.
  - The work moved to another computer because the Mac ran out of memory.

## Next
- Follow `docs/HANDOFF.md`: run art round 2, re-test both tools, final screenshots, art verdict. Then show Krish milestone 1, give the verdict, and wait for the go-ahead before milestone 2 (one tiny full loop).

## Open questions
- None. (The public test link is live: https://kkray19.github.io/makeover-game/. It shows round 1 art and is updated by hand, see `docs/HANDOFF.md`.)

## Known gaps / not verified
- iOS Safari: the iOS Simulator on the dev Mac hung at boot, so the art and touch were only checked in a desktop browser at iPhone size. Check on a real phone.
- Texture memory is estimated at 18 to 23 MB on an iPhone for one girl (see `docs/DECISIONS.md`); not yet measured on a device.
- Sound and haptics are milestone 6.
