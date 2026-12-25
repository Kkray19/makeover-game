/**
 * Placeholder tool: a plain stick with a tinted tip.
 *
 * @author Krish Kowli
 */
import type { ToolArt } from '../types';

export const stubTool = (id: string): ToolArt => ({
  id,
  bounds: { x: 0, y: 0, w: 164, h: 244 },
  tip: { x: 30, y: 208 },
  build: (_uid, tint = '#C9B2F2') =>
    `<path d="M30 208L120 30" stroke="#8FDCCB" stroke-width="22" stroke-linecap="round"/><circle cx="34" cy="204" r="22" fill="${tint}"/>`,
});
