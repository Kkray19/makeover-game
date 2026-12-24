# makeover-game

A touch-first, portrait makeover game for phones. A girl is having a very bad day. You give her a full makeover with your finger and send her off to meet the love of her life.

Working name. Try the art test: https://kkray19.github.io/makeover-game/ (best on a phone). The spec is [`docs/BRIEF.md`](docs/BRIEF.md), status is in [`docs/PROGRESS.md`](docs/PROGRESS.md) and defaults I picked are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Run it

Needs Node 20.19 or newer.

```bash
npm install
npm run dev        # serves on your Wi-Fi too: open the "Network" address on your phone
npm run check      # typecheck + lint + tests: run before every push
npm run build
```

On the phone (same Wi-Fi): the main page is the playable art test. Add `#gallery` to the address to see every look side by side.

## Stack

TypeScript (strict), Vite, React for menus, PixiJS for the makeover canvas. No accounts, ads, analytics or purchases. Progress saves on the device.

## Layout

| Path | What |
|---|---|
| `src/art/` | The character rig: geometry, layers, tool art. See [`docs/ART_GUIDE.md`](docs/ART_GUIDE.md) |
| `src/data/` | Girls, skin tones, hair colours, lipsticks, steps. Adding content starts here |
| `src/core/` | Pure game logic with unit tests: coverage maths, step state, saves |
| `src/game/` | The PixiJS stage: textures, masks, finger tools |
| `src/ui/` | React screens: the art test and the gallery |
| `scripts/render-art.ts` | Renders the art to PNG without a browser (`npm run art:render`) |
