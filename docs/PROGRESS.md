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
- **Milestone 1: Art test** on branch `milestone-1-art-test`. Seven artist agents are replacing the blockout layers with real art; a blind three-critic panel then scores it. After that: fix the critics' blockers, screenshots, draft PR, honest verdict on the art.

## Next
- Show Krish milestone 1, give the verdict, and wait for the go-ahead before milestone 2 (one tiny full loop).

## Open questions
- None yet.

## Known gaps / not verified
- iOS Safari: the iOS Simulator on the dev Mac hung at boot, so the art and touch were only checked in a desktop browser at iPhone size. Check on a real phone.
- Texture memory is estimated at about 20 MB on an iPhone for one girl (see `docs/DECISIONS.md`); not yet measured on a device.
- Sound and haptics are milestone 6.
