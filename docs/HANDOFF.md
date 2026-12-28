# Handoff to a fresh session

**Treat GitHub as the only copy.** Work has moved between computers before.

Read in this order: `CLAUDE.md`, `docs/BRIEF.md`, `docs/PROGRESS.md`, this file, `docs/ART_GUIDE.md`.

## Where things stand
- Two branches, stacked: `milestone-1-art-test` (draft pull request into `main`) and `milestone-2-full-loop` (draft pull request into `milestone-1-art-test`). **Nothing is merged. Krish merges,** milestone 1 first. Never push to `main`, never force-push.
- **Milestone 2 is finished and waiting for Krish.** What it does, how it was checked and what is not verified: `docs/PROGRESS.md`.
- iOS Safari and a real iPhone are untested.

## What to do next
1. Read Krish's answer. Do not start milestone 3 without a go-ahead.
2. No new art round unless Krish asks. The art verdict from milestone 1 is still open (`docs/ART_VERDICT.md`).

## How the game is put together
- `src/data/steps.ts` is the game: every step is one row (layers it adds and removes, tool, targets, camera view, options). `src/core/progress.ts` decides what she wears after which steps.
- `src/game/look.ts` turns the progress into a list of layers before and after the step. `src/game/MakeoverStage.ts` loads them as textures and paints between them. `window.makeoverStage.probe()` exists in dev only, for tests.
- `src/art/layers/` is the close-up face and hair, `src/art/scenes/` the other scenes, `src/art/tools/` the finger tools. Rules for new art: `docs/ART_GUIDE.md` and `docs/ART_GUIDE_M2.md`.
- A layer that changes with a player choice must list it in `uses`, or it keeps its old color. `src/art/scenes.test.ts` checks this.
- `src/ui/EndingScreen.tsx` is the drive, the date and the photo. `src/art/scenes/driver.ts` draws her at the wheel from the clothes on her full figure, and `src/game/photo.ts` draws the picture to keep.
- White rings mark the spots a step wants (`targets` in `src/data/targets.ts`). `clears` says what each spot takes away when that is more than the ring, like a lock of hair or a clump of brow.

## The public test link
https://kkray19.github.io/makeover-game/ is live. Krish chose to make the repo public for it (December 23, 2026). It serves the `gh-pages` branch, which holds only the built game, so no GitHub Actions workflow of ours is involved.

It does **not** update by itself. It shows milestone 2, the full game, built from `ccc4dc2` (published December 27, 2026). That yes covered this one update. To publish a newer build, ask Krish first, then:
1. `npm run check`, then `npx vite build --sourcemap false`.
2. Clone the `gh-pages` branch into a separate scratch folder, replace its files with the contents of `dist/`, and keep the empty `.nojekyll` file.
3. Commit and push `gh-pages` normally (no force-push). The site refreshes in a minute or two.

The repo is public now: never commit secrets, personal details or local paths.

## Gotchas
- The original repo path had spaces: always quote paths. In zsh an unquoted `$VAR` holding several words is not split. On macOS use `sed -i ''`.
- `npm run art:render` flags are in `scripts/render-art.ts` and `docs/ART_GUIDE.md`. `--crop` now cuts pixels from a full render (a tighter viewBox crashed resvg).
- The art gates (`src/art/layers.test.ts`, `src/art/scenes.test.ts`) render every layer for all five girls and three hair types.
- Editing a file while the dev server runs reloads the page. Do not run a long play-through against it while art is being edited; use a copy.
- Layers are SVG built from data and rasterized to textures at phone size; coverage is a CPU grid over the target shapes only (85% rule).
- Brief rules in `CLAUDE.md` still apply: JSDoc `@author Krish Kowli` on every source file, DECISIONS.md for small choices, no GitHub Actions, no attribution lines in commits or PRs.
