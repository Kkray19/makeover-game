# makeover-game

A touch-first, portrait makeover game for phones. A girl is having a very bad day. You give her a full makeover with your finger and send her off to meet the love of her life.

Working name. Milestone 2 plays from the pick screen to "The End" with one girl. The public link, https://kkray19.github.io/makeover-game/, still shows the older art test. The spec is [`docs/BRIEF.md`](docs/BRIEF.md), status is in [`docs/PROGRESS.md`](docs/PROGRESS.md) and defaults I picked are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Run it

Needs Node 22.13 or newer (the current 22 or 24 LTS is fine).

```bash
npm install
npm run dev        # serves on your Wi-Fi too: open the "Network" address on your phone
npm run check      # typecheck + lint + tests: run before every push
npm run build
```

On the phone (same Wi-Fi): pick Anika and fix her day. It is 64 short steps, and progress is saved after every one. Add `#gallery` to the address to see the faces side by side.

## Stack

TypeScript (strict), Vite, React for menus, PixiJS for the makeover canvas. No accounts, ads, analytics or purchases. Progress saves on the device.

## Layout

| Path | What |
|---|---|
| `src/data/` | Everything you can add to: girls, steps, shades, haircuts, nail polish, outfits, cars. Start here |
| `src/art/` | The drawings. `layers/` is her face and hair, `scenes/` is everywhere else, `tools/` is what you hold. See [`docs/ART_GUIDE.md`](docs/ART_GUIDE.md) and [`docs/ART_GUIDE_M2.md`](docs/ART_GUIDE_M2.md) |
| `src/core/` | Pure game rules with unit tests: coverage maths, step order, skipping, saves |
| `src/game/` | From progress to picture (`look.ts`), and the PixiJS stage that paints between two pictures |
| `src/ui/` | React screens: pick, play, the ending, the gallery |
| `scripts/render-art.ts` | Renders the art to PNG without a browser (`npm run art:render`) |
