# Handoff to a fresh session

Written because the Mac that built this ran out of memory and crashed twice. The work continues on another computer. **Everything is on GitHub; the Mac's workspace was temporary, so treat GitHub as the only copy.**

Read in this order: `CLAUDE.md`, `docs/BRIEF.md`, `docs/PROGRESS.md`, this file, `docs/ART_GUIDE.md`.

## Where things stand
- Branch `milestone-1-art-test`, draft pull request into `main`. **Nothing is merged. Krish merges.** Never push to `main`, never force-push.
- Done and committed: toolchain, rig contract, engine (coverage maths, step state, saves, all unit tested), Pixi stage, both tools (pimple wand and lipstick), art-test screen, `#gallery`, and **round 1 of the real art** (all 23 layers, three hair types, five girls).
- Also done since round 1: a soft smile built into the lip outline, a relaxed iris, `eyeSpacing` and `browArch` features, more varied faces, a smooth jaw and ear, and a crop-safe `npm run art:render`.
- Checked: typecheck, lint, 414 tests and `npm run build` pass. The built game was played in a desktop browser at 375x812: pimples pop, lipstick paints, the save restores after a reload, no console errors, and it works from a sub-folder address (like github.io).
- Round 1 critics (blind) scored the art 5 to 7 out of 10 and none called it shippable. Details: `docs/ART_CRITIQUE_ROUND1.md`.

## Restart these: they were cut off by the two crashes
1. **Art round 2 never ran.** It was launched three times and killed each time before any artist saved a file (the repo was clean afterwards). Run it again from `docs/handoff/art-round-2-workflow.txt` (see "Running round 2"). This is the main job.
2. **The full play-through of both tools with the final art.** Cut off twice. After round 2: pop every pimple with the wand, then paint the lipstick, in a browser at iPhone size, on Anika and at least one other girl and hair type, then reload and confirm the save restores. Fix anything that looks off.
3. **iPhone-size screenshots of the final art** for the pull request (`docs/screenshots/`, linked from the PR body with absolute URLs pinned to a commit SHA). Today's folder holds round-1 shots only.
4. **Round 2 critic panel and the honest art verdict.** Part of the workflow. Then write the verdict in the PR.
5. **iOS Safari is unverified.** The iOS Simulator hung at boot on the Mac. Try the simulator or a real phone; otherwise say plainly that it is untested.
6. **`docs/PROGRESS.md`** must be updated before every push.

## Running round 2
The script runs six artist agents (one owner per file set: face and body, eyes and brows, mouth and tools, straight hair, curly hair, coily hair), then three blind critics.
- With the Workflow tool: `Workflow({ scriptPath: "<copy docs/handoff/art-round-2-workflow.txt to a .js file>", args: { repo: "<absolute repo path>", out: "<absolute scratch folder for PNGs>" } })`.
- Without it: read the `ARTISTS` array and the `COMMON` prompt in the file, start six subagents with those briefs, then three critics from `CRITIC_COMMON`. Keep one owner per file; never let two agents edit the same file.
- The prompts use Unix shell syntax (`mkdir -p`); adapt on Windows.
- Artists must save finished steps into the real files as they go, so a crash never loses more than one step.
- Budget: round 2 is the second of at most three art rounds. After it, run `npm run check`, look at the art yourself, then decide on a third round or stop.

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
