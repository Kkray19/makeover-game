/**
 * Art for the eye and lip tools: brow pencil, eyeshadow brush, liner pen, lash curler, mascara, lip
 * pencil and gloss wand. Same set as the pimple wand and the lipstick (mint, lilac, cream, gold):
 * each is drawn upright with its working tip at the origin, then leaned 30 degrees so the tip sits at
 * the lower left of `bounds` and the handle clears the finger. The engine lands `tip` on the finger.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, url, type Stop } from '../svg';
import type { Point, Rect, ToolArt } from '../types';

const LEAN = 30;

const MINT = '#8FDCCB';
const MINT_DARK = '#4E9A9C';
const LILAC = '#C9B2F2';
const LILAC_DARK = '#79589C';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const CREAM_DARK = '#C9A58F';
const INK = '#2E1626';
const DUSK = '#5A2A55';
const WOOD = '#F0CFA2';
const WOOD_DARK = '#C08A5C';

// ---- Shared construction ----

/** Side-lit cylinder shading across a part's width. */
const cylinder = (id: string, c: string, dark: string, half: number, shine = 0.55): string =>
  linear(
    id,
    [
      { o: 0, c: mix(c, dark, 0.42) },
      { o: 0.16, c: mix(c, dark, 0.08) },
      { o: 0.34, c: lighten(c, shine) },
      { o: 0.5, c },
      { o: 0.78, c: mix(c, dark, 0.3) },
      { o: 1, c: mix(c, dark, 0.62) },
    ],
    -half,
    0,
    half,
    0,
    true,
  );

const GOLD_STOPS: readonly Stop[] = [
  { o: 0, c: mix(GOLD, GOLD_DARK, 0.75) },
  { o: 0.12, c: GOLD },
  { o: 0.28, c: lighten(GOLD, 0.8) },
  { o: 0.42, c: GOLD },
  { o: 0.62, c: mix(GOLD, GOLD_DARK, 0.45) },
  { o: 0.8, c: lighten(GOLD, 0.25) },
  { o: 0.9, c: mix(GOLD, GOLD_DARK, 0.3) },
  { o: 1, c: mix(GOLD, GOLD_DARK, 0.85) },
];

/** Polished gold: two bright bands with a warm core between them. */
const metal = (id: string, half: number): string => linear(id, GOLD_STOPS, -half, 0, half, 0, true);

/** A lustrous bead: white core, pastel body, a deeper edge. */
const pearl = (id: string, c: string, edge: string): string =>
  radial(id, [{ o: 0, c: '#FFFFFF' }, { o: 0.28, c: lighten(c, 0.7) }, { o: 0.62, c }, { o: 0.88, c: mix(c, edge, 0.6) }, { o: 1, c: mix(c, edge, 0.3) }], 0.5, 0.5, 0.56, 0.34, 0.3);

/** A symmetrical part: right-hand profile points [half width, y] from the tip upwards, corners rounded. */
function turned(profile: ReadonlyArray<readonly [number, number]>, round = 0): string {
  const right = profile.map(([w, y]) => ({ x: w, y }));
  const pts = [...right, ...[...right].reverse().map((p) => ({ x: -p.x, y: p.y }))];
  const toward = (p: Point, q: Point): Point => {
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const k = Math.min(round, len / 2) / len;
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
  };
  const d = pts.map((p, i) => {
    const a = toward(p, pts[(i + pts.length - 1) % pts.length] ?? p);
    const b = toward(p, pts[(i + 1) % pts.length] ?? p);
    return `${i ? 'L' : 'M'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
  });
  return `${d.join('')}Z`;
}

const fill = (d: string, paint: string, more = ''): string => `<path d="${d}" fill="${paint}"${more}/>`;
const line = (d: string, color: string, w: number, o = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${o}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** The long soft window of light down the left of a round part. */
const gleam = (x: number, y0: number, y1: number, w = 3, o = 0.7): string => line(`M${n(x)} ${y0}V${y1}`, '#FFFFFF', w, o);
const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;
const charm = (y: number, s: number, color: string): string => fill(heart(y, s), color, ` stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"`);

/** Soft drop shadow: silhouettes in translucent strokes, offset down and right. */
const shadowOf = (tip: Point, paths: ReadonlyArray<readonly [d: string, width: number]>): string =>
  `<g transform="translate(${n(tip.x + 9)} ${n(tip.y + 9)}) rotate(${LEAN})" fill="none" stroke="${DUSK}" stroke-opacity="0.042" stroke-linecap="round">` +
  paths.map(([d, w]) => Array.from({ length: 7 }, (_, i) => `<path d="${d}" stroke-width="${n(Math.max(1, w + 12 - i * 3.4))}"/>`).join('')).join('') +
  '</g>';

interface Plan {
  id: string;
  bounds?: Rect;
  tip?: Point;
  /** Rough silhouette for the drop shadow: centre lines and widths. */
  shadow: ReadonlyArray<readonly [d: string, width: number]>;
  tint: string;
  /** Gradients and parts, drawn upright with the working tip at 0, 0. */
  draw: (id: (name: string) => string, tint: string) => { defs: string; art: string };
}

const tool = ({ id: toolId, bounds = { x: 0, y: 0, w: 172, h: 246 }, tip = { x: 32, y: 208 }, shadow, tint: ownTint, draw }: Plan): ToolArt => ({
  id: toolId,
  bounds,
  tip,
  build: (uid, tint = ownTint) => {
    const { defs, art } = draw((name) => `${uid}-${toolId}-${name}`, tint);
    return `<defs>${defs}</defs>${shadowOf(tip, shadow)}<g transform="translate(${n(tip.x)} ${n(tip.y)}) rotate(${LEAN})">${art}</g>`;
  },
});

/** The dark side of a tint, warm and never black. */
const deepOf = (tint: string): string => mix(darken(tint, 0.4), '#5A1838', 0.25 * Math.min(1, luminance(tint) * 2.4));

/** Rows of bristles twisted round a wire, `half` wide at each point from 0 (first row) to 1 (last). */
function bristles(from: number, to: number, rows: number, half: (t: number) => number, dark: string, light: string): string {
  const row = (i: number, x0: number, x1: number, dy = 0): string => {
    const t = i / (rows - 1);
    const y = from + (to - from) * t + dy;
    const w = half(t);
    return `M${n(w * x0)} ${n(y - 2.4 * x0)}Q${n((w * (x0 + x1)) / 2)} ${n(y - 1.6)} ${n(w * x1)} ${n(y - 2.4 * x1)}`;
  };
  const all = Array.from({ length: rows }, (_, i) => i);
  const step = Math.abs(to - from) / (rows - 1);
  return (
    line(`M0 ${from}V${to}`, dark, half(0.5) * 1.05) +
    line(all.map((i) => row(i, -1, 1)).join(''), dark, step * 0.62) +
    line(all.map((i) => row(i, -0.86, -0.1, -0.6)).join(''), light, step * 0.24, 0.75)
  );
}

/** A sharpened pencil end: lead, then a cone of pale wood with the scalloped paint line above it. */
function sharpened(id: (name: string) => string, lead: string, leadDark: string, leadTop: number, cone: number, leadHalf: number, half: number): { defs: string; art: string } {
  const scallop = Array.from({ length: 3 }, (_, i) => {
    const w = (half * 2) / 3;
    const x = half - w * i;
    return `C${n(x - w * 0.1)} ${n(cone + 9)} ${n(x - w * 0.9)} ${n(cone + 9)} ${n(x - w)} ${n(cone - 1)}`;
  }).join('');
  return {
    defs: cylinder(id('wood'), WOOD, WOOD_DARK, half * 0.8) + cylinder(id('lead'), lead, leadDark, leadHalf, 0.4),
    art:
      fill(`M${n(-half)} ${cone - 2}L${n(-leadHalf)} ${leadTop}H${n(leadHalf)}L${n(half)} ${cone - 2}${scallop}Z`, url(id('wood'))) +
      fill(`M${n(-half)} ${cone + 1}L${n(-leadHalf)} ${leadTop}H${n(leadHalf)}L${n(half)} ${cone + 1}Z`, url(id('wood'))) +
      fill(`M${n(-leadHalf - 0.2)} ${leadTop - 0.5}C${n(-leadHalf * 0.8)} ${n(leadTop * 0.5)} -1.8 0 0 0S${n(leadHalf * 0.8)} ${n(leadTop * 0.5)} ${n(leadHalf + 0.2)} ${leadTop - 0.5}Z`, url(id('lead'))) +
      `<ellipse cx="${n(-leadHalf * 0.3)}" cy="${n(leadTop * 0.55)}" rx="${n(leadHalf * 0.18)}" ry="${n(-leadTop * 0.24)}" fill="#FFFFFF" fill-opacity="0.55"/>`,
  };
}
/** The painted barrel's lower edge, scalloped by the sharpener. */
const scalloped = (half: number, cone: number, top: number): string => {
  const w = (half * 2) / 3;
  const waves = Array.from({ length: 3 }, (_, i) => {
    const x = -half + w * i;
    return `Q${n(x + w / 2)} ${n(cone + 9)} ${n(x + w)} ${cone}`;
  }).join('');
  return `M${n(-half)} ${top}V${cone}${waves}V${top}Z`;
};

// ---- Brow pencil: slim, with a spoolie at the far end ----

const browPencil = tool({
  id: 'brow-pencil',
  tint: '#7A4B33',
  shadow: [['M0 -14V-206', 15]],
  draw: (id, tint) => {
    const point = sharpened(id, tint, darken(tint, 0.45), -13, -36, 4, 9);
    const hair = mix(darken(tint, 0.25), INK, 0.2);
    return {
      defs: point.defs + cylinder(id('barrel'), MINT, MINT_DARK, 9) + metal(id('gold'), 9.8) + metal(id('wire'), 2.6),
      art:
        `<rect x="-2.6" y="-166" width="5.2" height="16" fill="${url(id('wire'))}"/>` +
        bristles(-164, -210, 11, (t) => 6.4 + 5.6 * Math.sin(Math.PI * (0.12 + 0.8 * t)), hair, lighten(tint, 0.35)) +
        point.art +
        fill(scalloped(9, -36, -146), url(id('barrel'))) +
        gleam(-4, -46, -138, 2.6, 0.75) +
        charm(-92, 6, ROSE) +
        fill(turned([[9.8, -142], [9.8, -152], [5, -158]], 2), url(id('gold'))) +
        line('M-9.6 -147H9.6', GOLD_DARK, 1.2, 0.4),
    };
  },
});

// ---- Eyeshadow brush: a wide flat head loaded with the shade ----

const HEAD = 'M-12.5 -56C-14 -44 -19 -32 -19.6 -16C-19.9 -6 -17.6 -2.6 -12 -1.4C-7 -0.4 -3 0 0 0S7 -0.4 12 -1.4C17.6 -2.6 19.9 -6 19.6 -16C19 -32 14 -44 12.5 -56Z';

const shadowBrush = tool({
  id: 'shadow-brush',
  tint: '#C98A7E',
  shadow: [['M0 -14V-46', 32], ['M0 -60V-205', 12]],
  draw: (id, tint) => {
    const dark = deepOf(tint);
    const fibre = Array.from({ length: 11 }, (_, i) => {
      const k = (i - 5) / 5;
      return `M${n(k * 11)} -56C${n(k * 13)} -42 ${n(k * 17.6)} -28 ${n(k * 17)} ${n(-5 - 3 * k * k)}`;
    });
    return {
      defs:
        linear(id('head'), [{ o: 0, c: '#8E5F45' }, { o: 0.2, c: '#C99A76' }, { o: 0.4, c: '#F6E4CC' }, { o: 0.52, c: mix(tint, '#F6E4CC', 0.45) }, { o: 0.64, c: tint }, { o: 0.86, c: tint }, { o: 1, c: mix(tint, dark, 0.3) }]) +
        linear(id('side'), [{ o: 0, c: dark, a: 0.26 }, { o: 0.25, c: '#FFFFFF', a: 0.3 }, { o: 0.5, c: dark, a: 0 }, { o: 1, c: dark, a: 0.4 }], -20, 0, 20, 0, true) +
        metal(id('gold'), 13.5) +
        cylinder(id('handle'), LILAC, LILAC_DARK, 10) +
        pearl(id('bead'), MINT, MINT_DARK),
      art:
        fill(HEAD, url(id('head'))) +
        fill(HEAD, url(id('side'))) +
        line(fibre.filter((_, i) => i % 2 === 0).join(''), dark, 1, 0.26) +
        line(fibre.filter((_, i) => i % 2 === 1).join(''), '#FFFFFF', 1, 0.42) +
        `<circle cx="0" cy="-212" r="6.6" fill="${url(id('bead'))}"/>` +
        fill('M7.6 -92C10 -104 11 -122 9.6 -142C8.2 -164 5 -188 4.6 -207H-4.6C-5 -188 -8.2 -164 -9.6 -142C-11 -122 -10 -104 -7.6 -92Z', url(id('handle'))) +
        line('M-4.8 -102C-6.6 -122 -5.4 -152 -2.6 -192', '#FFFFFF', 2.6, 0.75) +
        charm(-126, 6.4, ROSE) +
        fill(turned([[13.6, -52], [13, -66], [8.6, -96]], 2), url(id('gold'))) +
        line('M-13.2 -60H13.2M-12.6 -66H12.6', GOLD_DARK, 1.2, 0.45),
    };
  },
});

// ---- Liner pen: a dark felt-tip with a fine nib ----

const linerPen = tool({
  id: 'liner-pen',
  tint: '#3A2230',
  shadow: [['M0 -26V-200', 24]],
  draw: (id, tint) => {
    const ink = darken(tint, 0.25);
    const body = mix('#5B3F78', tint, 0.35);
    return {
      defs:
        cylinder(id('nib'), ink, '#0E070C', 4.6, 0.35) +
        cylinder(id('grip'), LILAC, LILAC_DARK, 11) +
        cylinder(id('body'), body, darken(body, 0.55), 13.5, 0.42) +
        metal(id('gold'), 14.2),
      art:
        fill('M0 0C2.4 -7 4.2 -16 4.8 -27H-4.8C-4.2 -16 -2.4 -7 0 0Z', url(id('nib'))) +
        line('M-1.4 -10L-2 -21', '#FFFFFF', 1.3, 0.5) +
        fill(turned([[5.4, -24], [7, -34], [12.4, -58], [12.4, -66]], 2.4), url(id('grip'))) +
        line('M-7.4 -46Q0 -42.6 7.4 -46M-8.8 -51.5Q0 -48 8.8 -51.5', LILAC_DARK, 1.5, 0.5) +
        fill(turned([[13.5, -64], [13.5, -208]], 7), url(id('body'))) +
        fill(turned([[14.2, -62], [14.2, -73]], 2.4), url(id('gold'))) +
        fill('M-13.5 -178H13.5V-187H-13.5Z', url(id('gold'))) +
        gleam(-7.2, -82, -170, 3.2, 0.5) +
        // The flick it draws, as the pen's own mark.
        fill('M-7 -112C-2 -107 5 -110 9 -124C5.4 -118.4 -0.6 -117.4 -6 -120.4C-9.6 -122.4 -10.4 -116 -7 -112Z', CREAM) +
        `<circle cx="4" cy="-138" r="2.2" fill="${ROSE}"/><circle cx="-2.5" cy="-146" r="1.6" fill="${MINT}"/>`,
    };
  },
});

// ---- Lash curler: a little gold frame with soft pads and two round finger loops ----

const lashCurler = tool({
  id: 'lash-curler',
  bounds: { x: 0, y: 0, w: 186, h: 250 },
  tip: { x: 40, y: 202 },
  tint: MINT,
  shadow: [['M-26 2V-34L-6 -78M26 2V-34L6 -78M-26 4Q0 -8 26 4', 8], ['M0 -86C-8 -112 -20 -120 -22 -146M0 -86C8 -112 20 -120 22 -146', 9], ['M-42 -168A19 19 0 1 0 -4 -168A19 19 0 1 0 -42 -168M4 -168A19 19 0 1 0 42 -168A19 19 0 1 0 4 -168', 9]],
  draw: (id) => {
    const arm = (m: 1 | -1): string => `M${-3 * m} -84C${3 * m} -108 ${17 * m} -118 ${21 * m} -148`;
    const ring = (m: 1 | -1): string =>
      `<circle cx="${23 * m}" cy="-170" r="18" fill="none" stroke="${LILAC_DARK}" stroke-width="10"/>` +
      `<circle cx="${23 * m}" cy="-170" r="18" fill="none" stroke="${url(id(m < 0 ? 'loopL' : 'loopR'))}" stroke-width="8.4"/>` +
      line(`M${23 * m - 17.4} -174A18 18 0 0 1 ${23 * m - 5} -187.2`, '#FFFFFF', 2.8, 0.85) +
      line(`M${23 * m + 16.4} -163A18 18 0 0 1 ${23 * m + 8} -153.8`, '#FFFFFF', 1.8, 0.45);
    const rod = (d: string, w: number, paint = url(id('gold'))): string => line(d, mix(GOLD, GOLD_DARK, 0.95), w + 1.6) + line(d, paint, w);
    const frame = 'M-26 3V-32C-26 -54 -6 -56 -5 -82M26 3V-32C26 -54 6 -56 5 -82';
    const loop = (name: string, cx: number): string => linear(id(name), [{ o: 0, c: lighten(LILAC, 0.45) }, { o: 0.45, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.6) }], cx - 14, -186, cx + 14, -154, true);
    return {
      defs:
        linear(id('gold'), GOLD_STOPS, -30, 0, 30, 6, true) +
        linear(id('rod'), [{ o: 0, c: lighten(GOLD, 0.7) }, { o: 0.4, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.5) }], -10, -120, 14, -112, true) +
        loop('loopL', -23) +
        loop('loopR', 23) +
        pearl(id('bead'), MINT, MINT_DARK),
      art:
        // Handles and loops, then the frame, then the two padded bars the lashes go between.
        rod(arm(-1), 7, url(id('rod'))) +
        rod(arm(1), 7, url(id('rod'))) +
        ring(-1) +
        ring(1) +
        rod(frame, 5.4) +
        line('M-27 -2V-32C-27 -52 -9 -55 -6.4 -76', '#FFFFFF', 1.5, 0.75) +
        rod('M-26 -30Q0 -44 26 -30', 7) +
        line('M-23 -26.4Q0 -39.4 23 -26.4', MINT_DARK, 6) +
        line('M-23 -27.2Q0 -40.2 23 -27.2', MINT, 4.4) +
        rod('M-26 6Q0 -8 26 6', 8) +
        line('M-23.4 0.4Q0 -12.4 23.4 0.4', MINT_DARK, 6.4) +
        line('M-23.4 -0.4Q0 -13.2 23.4 -0.4', lighten(MINT, 0.15), 4.6) +
        line('M-19 -3.4Q-10 -7.4 -3 -8', '#FFFFFF', 1.6, 0.9) +
        `<circle cx="0" cy="-86" r="10.6" fill="${mix(GOLD, GOLD_DARK, 0.7)}"/><circle cx="0" cy="-86" r="9.4" fill="${url(id('bead'))}"/>` +
        fill(heart(-85.6, 4.6), ROSE),
    };
  },
});

// ---- Mascara: the wand in its cap ----

const mascara = tool({
  id: 'mascara',
  tint: '#2B1A2A',
  shadow: [['M0 -10V-56', 16], ['M0 -108V-198', 30]],
  draw: (id, tint) => ({
    defs:
      cylinder(id('stem'), mix(tint, '#6A4A78', 0.45), INK, 3.4, 0.5) +
      metal(id('gold'), 17.6) +
      metal(id('neck'), 10) +
      cylinder(id('cap'), LILAC, LILAC_DARK, 17) +
      cylinder(id('band'), MINT, MINT_DARK, 17),
    art:
      `<rect x="-3.4" y="-92" width="6.8" height="32" fill="${url(id('stem'))}"/>` +
      bristles(-3.4, -62, 14, (t) => 5 + 7.4 * Math.sin(Math.PI * (0.1 + 0.74 * t)) ** 0.8, mix(tint, INK, 0.35), '#A48BC4') +
      fill(turned([[9, -82], [10, -86], [10, -98]], 2), url(id('neck'))) +
      fill(turned([[17, -96], [15.4, -210]], 9), url(id('cap'))) +
      fill('M-16.4 -132H16.4L16.2 -148H-16.2Z', url(id('band'))) +
      line('M-16.4 -132H16.4M-16.2 -148H16.2', lighten(GOLD, 0.3), 2.2, 0.95) +
      fill(turned([[17.6, -94], [17.6, -106]], 2.6), url(id('gold'))) +
      line('M-17.4 -100H17.4', GOLD_DARK, 1.2, 0.4) +
      gleam(-8.6, -113, -126, 3.4, 0.75) +
      gleam(-8.4, -155, -194, 3.4, 0.75) +
      charm(-174, 7.6, ROSE),
  }),
});

// ---- Lip pencil: its barrel is the shade it draws ----

const lipPencil = tool({
  id: 'lip-pencil',
  tint: '#D42650',
  shadow: [['M0 -18V-202', 20]],
  draw: (id, tint) => {
    const dark = deepOf(tint);
    const point = sharpened(id, tint, dark, -17, -46, 5.4, 12.5);
    return {
      defs:
        point.defs +
        linear(
          id('barrel'),
          [{ o: 0, c: mix(tint, dark, 0.45) }, { o: 0.2, c: mix(tint, dark, 0.15) }, { o: 0.2, c: lighten(tint, 0.34) }, { o: 0.52, c: lighten(tint, 0.1) }, { o: 0.52, c: mix(tint, dark, 0.2) }, { o: 1, c: mix(tint, dark, 0.75) }],
          -12.5,
          0,
          12.5,
          0,
          true,
        ) +
        metal(id('gold'), 13.4) +
        pearl(id('end'), CREAM, CREAM_DARK),
      art:
        `<ellipse cx="0" cy="-203" rx="11" ry="9.6" fill="${url(id('end'))}"/>` +
        point.art +
        fill(scalloped(12.5, -46, -192), url(id('barrel'))) +
        gleam(-4.4, -58, -180, 2.6, 0.6) +
        fill(turned([[13.4, -186], [13.4, -200]], 2.6), url(id('gold'))) +
        line('M-13.2 -193H13.2', GOLD_DARK, 1.2, 0.4) +
        fill(turned([[13, -164], [13, -170]], 1), url(id('gold'))) +
        fill(heart(-116, 7.4), lighten(GOLD, 0.35), ` stroke="${CREAM}" stroke-width="1.4" stroke-linejoin="round"`),
    };
  },
});

// ---- Lip gloss: a dripping doe-foot on a clear stem ----

const FOOT = 'M-2 0C-9.4 -1 -12 -10 -11 -22C-10.2 -33 -5.6 -40 -4.4 -50H4.4C5.6 -41 10.8 -33 10.8 -21C10.8 -10 5.6 1 -2 0Z';

const gloss = tool({
  id: 'gloss',
  tint: '#E0607E',
  shadow: [['M0 -12V-38', 18], ['M0 -108V-198', 32]],
  draw: (id, tint) => {
    const dark = deepOf(tint);
    const wet = lighten(tint, 0.08);
    return {
      defs:
        linear(id('foot'), [{ o: 0, c: mix(tint, dark, 0.35) }, { o: 0.3, c: lighten(wet, 0.3) }, { o: 0.6, c: wet }, { o: 1, c: mix(tint, dark, 0.5) }], -11, 0, 11, 0, true) +
        linear(id('stem'), [{ o: 0, c: mix(tint, '#FFFFFF', 0.45) }, { o: 0.35, c: '#FFFFFF' }, { o: 1, c: mix(tint, '#FFFFFF', 0.3) }], -4, 0, 4, 0, true) +
        metal(id('gold'), 18.6) +
        metal(id('neck'), 10) +
        cylinder(id('cap'), CREAM, CREAM_DARK, 18, 0.9) +
        pearl(id('gem'), MINT, MINT_DARK),
      art:
        `<rect x="-4" y="-94" width="8" height="50" fill="${url(id('stem'))}"/>` +
        fill(FOOT, url(id('foot'))) +
        // Wet shine and a slow drip on the way back up.
        fill('M-6.8 -13C-7.8 -22 -5.6 -29 -3 -34C-1.2 -31 -3.4 -22 -2.8 -12C-2.6 -6.6 -6.2 -7.4 -6.8 -13Z', '#FFFFFF', ' fill-opacity="0.85"') +
        `<ellipse cx="4.4" cy="-10" rx="2" ry="3.4" transform="rotate(24 4.4 -10)" fill="#FFFFFF" fill-opacity="0.5"/>` +
        fill(turned([[9, -82], [10, -86], [10, -98]], 2), url(id('neck'))) +
        fill(turned([[18, -96], [18, -182], [12, -206]], 11), url(id('cap'))) +
        fill(turned([[18.6, -94], [18.6, -107]], 2.8), url(id('gold'))) +
        line('M-18.4 -100.5H18.4', GOLD_DARK, 1.2, 0.4) +
        gleam(-12.2, -116, -178, 3, 0.95) +
        `<path d="${heart(-146, 9)}" fill="${tint}" stroke="${GOLD}" stroke-width="2.2" stroke-linejoin="round"/>` +
        line('M-5.8 -148.4C-6 -151 -4.6 -152.2 -3.4 -151.6', '#FFFFFF', 1.7, 0.85) +
        `<circle cx="0" cy="-206" r="6.4" fill="${url(id('gem'))}"/>`,
    };
  },
});

export const eyesTools: ToolArt[] = [browPencil, shadowBrush, linerPen, lashCurler, mascara, lipPencil, gloss];
