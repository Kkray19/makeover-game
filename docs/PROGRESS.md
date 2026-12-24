# Progress

Read `docs/BRIEF.md` first. Update this file before every push.

## Done
- Repo (public since December 23, 2026), docs, rules, decisions.
- Toolchain: TypeScript 6 (strict), Vite 8, React 19, PixiJS 8, Vitest 5, ESLint 10 with an `@author` header rule. `npm run check` runs typecheck, lint and tests.
- Rig contract (`src/art/`): geometry from `Features`, layer registry and z order, hand-tuned skin ramps for all five tones, three hair modules, a headless PNG preview (`npm run art:render`) and an art gate test that checks every layer for every girl.
- Engine: pure coverage grid (85% rule, per-pimple regions), step state machine, versioned on-device save. All unit tested.
- Pixi stage: layers rasterized to textures at the phone's pixel size, "before"/"after" reveal through a painted mask, brush lifted above the fingertip on touch, pimples pop, steps finish themselves at 85%.
- Screens: the playable art test (pimple remover, then lipstick, then a finished-look toggle, art-test controls for skin tone and hair type) and `#gallery`.

## Finished, waiting for Krish
- **Milestone 1: Art test** on branch `milestone-1-art-test` (draft PR into `main`, not merged). **Do not start milestone 2 without a go-ahead.**
  - Round 1 art is in and committed; blind critics scored it 5 to 7 out of 10, none shippable (`docs/ART_CRITIQUE_ROUND1.md`).
  - Shared fixes already in: smile in the lip outline, calmer iris, eye-spacing and brow-arch features, more varied faces, smooth jaw and ear, crop-safe preview.
  - **Art round 2 is done and pushed** (December 24, 2026): all six artists, plus shared face geometry fixes (a real smile, a softer jaw, more distinct noses). The three blind critics have scored it. All three said "not shippable" (see `docs/ART_CRITIQUE_ROUND2.md`). `npm run build` passes, and Anika, Hana and Imani each play through in real Chrome at iPhone size: pimples, lipstick, reload, reset.
  - **Art round 3 (the last one) is done and pushed** (December 24, 2026). Each girl has her own jaw, chin, nose length, brow, smile and hairstyle as data (`src/data/girls.ts`), and the finished look has its own `eyesHappy` and `lipsSmile` layers. When the lipstick step ends, the painted lips melt into her smile. The three blind critics scored it 5.5 to 8 out of 10, none shippable (`docs/ART_CRITIQUE_ROUND3.md`). Small finishing fixes from their notes are in.
  - **Final check** (December 24, 2026): `npm run check` passes (444 tests) and `npm run build` passes (645 kB of main script, 213 kB compressed). In real Chrome at iPhone size, all five girls, plus Imani with straight hair, play through on the dev server: pimples, lipstick, shade change, reload keeps the save, Again starts over, no errors. The production build was also played through as Anika. It first draws in 2.2 s, then 0.3 s on a reload (fast desktop, not a phone).
  - **Verdict: not good enough to sell yet, good enough to build on.** See `docs/ART_VERDICT.md` for the options.
  - Fixed `npm run art:render --crop`: it copied the whole image once per output row and could take up to 30 GB of memory per run, which is the likely cause of the two Mac crashes. A scratch script with the same mistake was caught taking 17 GB on the Windows PC. Same output, 2 s instead of 14 s.

## Next
- Wait for Krish. Then milestone 2 (one tiny full loop), unless Krish picks another option.

## Open questions
- Which art option in `docs/ART_VERDICT.md`?
- May the public test link be updated? https://kkray19.github.io/makeover-game/ still shows round 1 art. Ask first; the steps are in `docs/HANDOFF.md`.

## Known gaps / not verified
- iOS Safari: untested. The iOS Simulator hung on the Mac and the Windows PC cannot run it, so the art and touch were only checked in Chrome at iPhone size. On a real iPhone, look first at soft shadows (straight hair, happy eyes), curly hair and the pimples, which use blur, reuse and clipping that Safari may draw differently.
- The art test only features Anika. The other girls were played by swapping the girl in the dev server; on a phone, see them in `#gallery`.
- Front hair and the finished smile are up to 118 KB of markup per layer, over the 80 KB guide. Loading speed on a phone is not measured.
- Texture memory is estimated at 18 to 23 MB on an iPhone for one girl (see `docs/DECISIONS.md`); not yet measured on a device.
- Sound and haptics are milestone 6.
