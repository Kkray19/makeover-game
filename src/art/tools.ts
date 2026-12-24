/**
 * Art for the finger tools: the pimple remover and the lipstick. Each is drawn in local space
 * with a `tip` anchor; the engine positions it so the tip sits just off the finger.
 * (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import type { ToolArt } from './types';

export const pimpleTool: ToolArt = {
  id: 'pimple-remover',
  bounds: { x: 0, y: 0, w: 120, h: 220 },
  tip: { x: 30, y: 200 },
  build: () => `<rect x="24" y="20" width="26" height="170" rx="13" fill="#7AD3C8"/><circle cx="37" cy="196" r="12" fill="#C9F3EE"/>`,
};

export const lipstickTool: ToolArt = {
  id: 'lipstick',
  bounds: { x: 0, y: 0, w: 120, h: 260 },
  tip: { x: 40, y: 70 },
  build: (_uid, tint = '#D42650') =>
    `<rect x="22" y="70" width="36" height="40" fill="${tint}"/><rect x="18" y="110" width="44" height="130" rx="8" fill="#2F2A3A"/>`,
};
