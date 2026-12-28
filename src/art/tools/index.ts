/**
 * Every finger tool by id.
 *
 * @author Krish Kowli
 */
import type { ToolArt } from '../types';
import { lipstickTool, pimpleTool } from './classic';
import { complexionTools } from './complexion';
import { eyesTools } from './eyes';
import { hairTools } from './hair';
import { limbsTools } from './limbs';
import { nailsTools } from './nails';
import { spaTools } from './spa';

export const TOOL_ARTS: readonly ToolArt[] = [
  pimpleTool,
  lipstickTool,
  ...spaTools,
  ...hairTools,
  ...limbsTools,
  ...complexionTools,
  ...eyesTools,
  ...nailsTools,
];

export function getTool(id: string): ToolArt {
  const tool = TOOL_ARTS.find((t) => t.id === id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}
