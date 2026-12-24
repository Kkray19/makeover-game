# Progress

Read `docs/BRIEF.md` first. Update this file before every push.

## Done
- Private repo, docs, rules, decisions.
- Toolchain: TypeScript 6 (strict), Vite 8, React 19, PixiJS 8, Vitest 5, ESLint 10 with an `@author` header rule. `npm run check` runs typecheck, lint and tests.
- Rig contract (`src/art/`): geometry from `Features`, layer registry and z order, hand-tuned skin ramps for all five tones, three hair modules, a headless PNG preview (`npm run art:render`) and an art gate test that checks every layer for every girl.
- Engine: pure coverage grid (85% rule, per-pimple regions), step state machine, versioned on-device save. All unit tested.
- Pixi stage: layers rasterized to textures at the phone's pixel size, "before"/"after" reveal through a painted mask, brush lifted above the fingertip on touch, pimples pop, steps finish themselves at 85%.
- Screens: the playable art test (pimple remover, then lipstick, then a finished-look toggle, art-test controls for skin tone and hair type) and `#gallery`.

## In progress
- **Milestone 1: Art test** on branch `milestone-1-art-test`.
  - Round 1 art is in: every layer is real art, no blockouts left. Three blind critics scored it 5 to 7 out of 10 and none called it shippable. Main complaints: a blank, stern finished face, five faces that looked like one recoloured, and stiff styled hair.
  - Shared fixes for that are in: a smile built into the lip outline, a calmer iris, new eye-spacing and brow-arch features, more varied face data, a smoother jaw and ear.
  - Round 2 (six artists on expression, noses, eyes and all three hair types, then the critics again) was cut off by a computer restart before any file changed, and is being run again.
  - Then: re-test both tools, screenshots, draft PR, honest verdict on the art.

## Next
- Show Krish milestone 1, give the verdict, and wait for the go-ahead before milestone 2 (one tiny full loop).

## Open questions
- Krish wants a github.io link to share for testing once milestone 1 is merged. A Pages site is public even when the repo is private, so agree how to host it first.

## Known gaps / not verified
- iOS Safari: the iOS Simulator on the dev Mac hung at boot, so the art and touch were only checked in a desktop browser at iPhone size. Check on a real phone.
- Texture memory is estimated at 18 to 23 MB on an iPhone for one girl (see `docs/DECISIONS.md`); not yet measured on a device.
- Sound and haptics are milestone 6.
