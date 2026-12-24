# Decisions

One line per default I picked, with the reason.

- `docs/BRIEF.md` holds "The game", "Tech" and "Milestones" (not just up to Milestones). A session picking this up cold needs the milestone list.
- `CLAUDE.md` is the "How to work" section verbatim, under a one-line project header. Commands and layout live in `README.md`, not `CLAUDE.md`.
- The working name stays `makeover-game` for the repo and folder. Renaming a repo later is cheap.
- npm for packages. It ships with Node and keeps the later Capacitor step simple.
- Screenshots for pull requests are committed under `docs/screenshots/` and linked from the PR body. A private repo has no other place to host them.
