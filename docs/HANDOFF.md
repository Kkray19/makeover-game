# Handoff to a fresh session

Written because the Mac that built this ran out of memory and crashed twice. The work continues on another computer. **Everything is on GitHub; the Mac's workspace was temporary, so treat GitHub as the only copy.**

Read in this order: `CLAUDE.md`, `docs/BRIEF.md`, `docs/PROGRESS.md`, this file, `docs/ART_GUIDE.md`.

## Where things stand
- Branch `milestone-1-art-test`, draft pull request into `main`. **Nothing is merged. Krish merges.** Never push to `main`, never force-push.
- Done and committed: toolchain, rig contract, engine (coverage maths, step state, saves, all unit tested), Pixi stage, both tools (pimple wand and lipstick), art-test screen, `#gallery`, and **art rounds 1 and 2** (every layer, three hair types, five girls).
- Round 1 and round 2 critics (blind) scored the art 5 to 7 out of 10 and none called it shippable. Details: `docs/ART_CRITIQUE_ROUND1.md`, `docs/ART_CRITIQUE_ROUND2.md`.
- **Art round 3 is the last one allowed.** `docs/PROGRESS.md` says how far it got.

## If round 3 was cut off
1. Artists save finished steps into the real files, so look at `git status` and `git diff` first and keep what renders and passes `npm run check`.
2. Run the missing artists again from `docs/handoff/art-round-3-workflow.txt`: six artists (one owner per file set), then three blind critics.
   - With the Workflow tool: copy the file to a `.js` file and run it with `args: { repo: "<absolute repo path>", out: "<absolute scratch folder for PNGs>" }`.
   - Without it: read the `ARTISTS` array and the `COMMON` prompt, start one subagent per brief, then three critics from `CRITIC_COMMON`. Never let two agents edit the same file.
3. Then: play both tools through in a browser at iPhone size on Anika and one other hair type, reload to check the save, take new screenshots into `docs/screenshots/`, update the pull request (absolute image URLs pinned to a commit SHA), and write the honest verdict. No fourth round.
4. iOS Safari is unverified: the simulator hung on the Mac and the Windows PC cannot run it. Test on a real iPhone.

## What to tell Krish at the end of milestone 1
What works, what to open on the phone (`npm run dev` prints a Network address; same Wi-Fi), and an honest verdict on the art with options: keep iterating code-drawn art, hire an illustrator for faces and hair on the same rig, or generated layers (risks: style drift and transparency). Then **stop and wait for his go-ahead** before milestone 2.

## The public test link
https://kkray19.github.io/makeover-game/ is live. Krish chose to make the repo public for it (December 23, 2026). It serves the `gh-pages` branch, which holds only the built game, so no GitHub Actions workflow of ours is involved.

It does **not** update by itself. It currently shows the round 1 art. To publish a newer build, ask Krish first, then:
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
