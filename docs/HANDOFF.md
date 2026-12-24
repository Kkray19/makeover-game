# Handoff to a fresh session

Written because the Mac that built this ran out of memory and crashed twice. The work continues on another computer. **Everything is on GitHub; the Mac's workspace was temporary, so treat GitHub as the only copy.**

Read in this order: `CLAUDE.md`, `docs/BRIEF.md`, `docs/PROGRESS.md`, this file, `docs/ART_GUIDE.md`.

## Where things stand
- Branch `milestone-1-art-test`, draft pull request into `main`. **Nothing is merged. Krish merges.** Never push to `main`, never force-push.
- **Milestone 1 is finished and waiting for Krish.** Done and committed: toolchain, rig contract, engine (coverage maths, step state, saves, all unit tested), Pixi stage, both tools (pimple wand and lipstick), art-test screen, `#gallery`, and art rounds 1, 2 and 3 (every layer, three hair types, five girls).
- Blind critics scored all three rounds and none called the art shippable (`docs/ART_CRITIQUE_ROUND1.md`, `ROUND2`, `ROUND3`). The verdict and the options are in `docs/ART_VERDICT.md`. **Three rounds was the limit: no fourth round unless Krish asks.**
- iOS Safari and a real iPhone are untested.

## What to do next
1. Read Krish's answer: which art option, and whether to start milestone 2. Do neither without it. What milestone 2 still needs is listed in `docs/PROGRESS.md` under "Next".
2. The round 3 briefs are kept in `docs/handoff/art-round-3-workflow.txt`. They are a good template if Krish wants more code-drawn art: one owner per file set, then blind critics.

## The public test link
https://kkray19.github.io/makeover-game/ is live. Krish chose to make the repo public for it (December 23, 2026). It serves the `gh-pages` branch, which holds only the built game, so no GitHub Actions workflow of ours is involved.

It does **not** update by itself. It shows the final milestone 1 art, built from `3a356f5` (published December 24, 2026). That yes covered this one update. To publish a newer build, ask Krish first, then:
1. `npm run check`, then `npx vite build --sourcemap false`.
2. Clone the `gh-pages` branch into a separate scratch folder, replace its files with the contents of `dist/`, and keep the empty `.nojekyll` file.
3. Commit and push `gh-pages` normally (no force-push). The site refreshes in a minute or two.

The repo is public now: never commit secrets, personal details or local paths.

## Gotchas
- The original repo path had spaces: always quote paths. In zsh an unquoted `$VAR` holding several words is not split. On macOS use `sed -i ''`.
- `npm run art:render` flags are in `scripts/render-art.ts` and `docs/ART_GUIDE.md`. `--crop` now cuts pixels from a full render (a tighter viewBox crashed resvg).
- The art gate (`src/art/layers.test.ts`) renders every layer for all five girls and three hair types. Keep markup under about 80 KB per layer.
- Layers are SVG built from data and rasterized to textures at phone size; coverage is a CPU grid over the target shapes only (85% rule).
- Brief rules in `CLAUDE.md` still apply: JSDoc `@author Krish Kowli` on every source file, DECISIONS.md for small choices, no GitHub Actions, no attribution lines in commits or PRs.
