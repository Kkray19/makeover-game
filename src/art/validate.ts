/**
 * Cheap static checks for layer SVG markup: unique ids, no dangling references, nothing that
 * breaks rasterizing on iOS Safari (foreignObject, external images, scripts, text).
 *
 * @author Krish Kowli
 */

const FORBIDDEN = [/<foreignObject/i, /<image[\s>]/i, /<script/i, /<text[\s>]/i, /<style[\s>]/i, /\son[a-z]+=/i];

/** Returns a list of problems; empty means the markup passes. */
export function checkMarkup(markup: string): string[] {
  const problems: string[] = [];
  const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1] ?? '');
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) problems.push(`duplicate id "${id}"`);
    seen.add(id);
  }
  const refs = [
    ...[...markup.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1] ?? ''),
    ...[...markup.matchAll(/(?:xlink:)?href="#([^"]+)"/g)].map((m) => m[1] ?? ''),
  ];
  for (const ref of refs) {
    if (!seen.has(ref)) problems.push(`reference to missing id "${ref}"`);
  }
  for (const re of FORBIDDEN) {
    if (re.test(markup)) problems.push(`forbidden markup ${re}`);
  }
  if (/NaN|undefined|Infinity/.test(markup)) problems.push('markup contains NaN / undefined / Infinity');
  return problems;
}
