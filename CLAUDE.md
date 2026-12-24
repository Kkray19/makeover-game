# makeover-game

Project rules for every Claude session. The spec is `docs/BRIEF.md`.

## How to work
- Read `docs/BRIEF.md` and `docs/PROGRESS.md` at the start of every session. Update PROGRESS.md before every push, so any new session, on my Mac or in the cloud, can pick up cold.
- After the first commit, work on a branch per milestone with a draft pull request. I merge. Never push to main or force-push.
- Look at your own work: run it in a real browser at iPhone size, take screenshots, and fix what looks off before you show me. Put the screenshots in the pull request.
- Give me a dev server address I can open on my phone over the same Wi-Fi (`vite --host`), and tell me what to try.
- Unit test the step logic, coverage math and saves. No GitHub Actions for now, because my minutes are limited. Run typecheck, lint and tests yourself before each push.
- Ask me before you deploy anything, create an account, spend money or make the repo public.
- Every source file starts with a JSDoc header that includes `@author Krish Kowli`. Brief comments for major sections only, never line by line.
- If a small choice is open, pick a default, note it in DECISIONS.md and keep going.
