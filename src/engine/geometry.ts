// Plan geometry (02 §I): member lines clipped to the boundary, tributary strips, crossings.
// Rectangle and circle produce the same Layout, so the load path and solvers downstream do not
// depend on the boundary shape ("one engine, templates as data").
//
// Families: stiffeners run vertically (constant x); girders and transverse stiffeners run
// horizontally (constant y). The plating spans to one family (P-05): either the stiffeners
// (pressure strips in x) or the transverses (pressure strips in y, shared with the parallel girders).
//
// Circle, centre origin. EQ-30 chord c(d) = 2√(R² − d²) (Pythagoras, DER).
// EQ-31 strip area between offsets d₁ < d₂: A = F(d₂) − F(d₁), F(d) = d√(R² − d²) + R² asin(d/R)
// (∫ c(d) dd, DER). EQ-32 member segments from line–line and line–circle intersections (DER).

import { planeOf, type FamilyKey, type PanelPlane, type ProjectInputs } from './types';

export class GeometryError extends Error {}

/** EQ-30. Throws a GeometryError for |d| ≥ R (the member does not exist; B11, B14). */
export function chord(R: number, d: number): number {
  if (!(R > 0)) throw new GeometryError(`Circle radius must be positive (R = ${R}).`);
  if (!(Math.abs(d) < R)) throw new GeometryError(`Offset |d| = ${Math.abs(d)} mm is not less than R = ${R} mm: the line does not cross the circle.`);
  return 2 * Math.sqrt(R * R - d * d);
}

/** EQ-31 antiderivative of c(d); d is clamped to [−R, R]. */
export function stripF(R: number, d: number): number {
  const u = Math.max(-R, Math.min(R, d));
  return u * Math.sqrt(Math.max(0, R * R - u * u)) + R * R * Math.asin(u / R);
}

/** EQ-31: plating area of the circle between the lines at offsets d1 < d2. */
export function stripArea(R: number, d1: number, d2: number): number {
  return stripF(R, d2) - stripF(R, d1);
}

export type Family = FamilyKey;
/** All families, softest-typical first (for stable ordering in tables and checks). */
export const FAMILIES: Family[] = ['transverse', 'stiffener', 'girder', 'vgirder'];
/** Primary members: horizontal and vertical girders (Stage 4; P-26). */
export const isPrimary = (f: Family) => f === 'girder' || f === 'vgirder';
export interface FamilyWords {
  /** Singular name, e.g. "Vertical stiffener" (member k is "Vertical stiffener k"). */
  one: string;
  /** Plural, lower case, e.g. "vertical stiffeners". */
  many: string;
  /** Short plan label prefix, e.g. "VS" (VS1, VS2 …). */
  short: string;
  /** Direction in plan, in words. */
  runs: string;
}

/** Member names by panel plane (feedback round 1): a bulkhead's stiffeners are vertical and its
 *  girders horizontal; a deck's stiffeners are longitudinals and its girders transverse. */
export function familyWords(plane: PanelPlane): Record<Family, FamilyWords> {
  return plane === 'deck'
    ? {
        stiffener: { one: 'Longitudinal', many: 'longitudinals', short: 'L', runs: 'fore and aft (y)' },
        transverse: { one: 'Transverse stiffener', many: 'transverse stiffeners', short: 'TS', runs: 'athwartships (x)' },
        girder: { one: 'Transverse girder', many: 'transverse girders', short: 'TG', runs: 'athwartships (x)' },
        vgirder: { one: 'Longitudinal girder', many: 'longitudinal girders', short: 'LG', runs: 'fore and aft (y)' },
      }
    : {
        stiffener: { one: 'Vertical stiffener', many: 'vertical stiffeners', short: 'VS', runs: 'vertically (y)' },
        transverse: { one: 'Transverse stiffener', many: 'transverse stiffeners', short: 'TS', runs: 'horizontally (x)' },
        girder: { one: 'Horizontal girder', many: 'horizontal girders', short: 'HG', runs: 'horizontally (x)' },
        vgirder: { one: 'Vertical girder', many: 'vertical girders', short: 'VG', runs: 'vertically (y)' },
      };
}

export interface Strip {
  /** Limits across the member (x for a stiffener, y for a horizontal member). */
  lo: number;
  hi: number;
  /** Plating area of the strip inside the boundary (EQ-31 for a circle). */
  area: number;
  /** Equivalent uniform breadth b̄ = area / span (EQ-33); equals hi − lo for a rectangle. */
  bEq: number;
}

export interface MemberLine {
  /** Index into Layout.members. */
  id: number;
  family: Family;
  /** 1-based number within the family (left to right, or bottom to top). */
  k: number;
  name: string;
  /** 'v' = constant x, runs along y; 'h' = constant y, runs along x. */
  dir: 'v' | 'h';
  /** Plan position across the member (x for 'v', y for 'h'). */
  pos: number;
  /** End A and end B along the member, in plan coordinates (y for 'v', x for 'h'). */
  s0: number;
  s1: number;
  /** Chord / span between the boundary supports (EQ-30 for a circle). */
  span: number;
  /** Attached-plate breadth: half-way to the neighbouring parallel plate supports (used for b_e). */
  b: number;
  /** Pressure strip, if the plating spans to this member's direction; otherwise null. */
  strip: Strip | null;
  /** Ids of the members crossing this one strictly inside its span, ordered along the member. */
  crossings: number[];
}

export interface Layout {
  shape: 'rectangle' | 'circle';
  /** Circle radius, or null. */
  R: number | null;
  /** Plan extent in the boundary's own coordinates. */
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  /** Plating area inside the boundary (B·L or πR²). */
  area: number;
  /** Member family names for this panel plane. */
  names: Record<Family, FamilyWords>;
  /** Direction of the members the plating spans to: 'v' = stiffeners, 'h' = transverses (+ girders). */
  pressureDir: 'v' | 'h';
  members: MemberLine[];
  stiffeners: MemberLine[];
  transverses: MemberLine[];
  girders: MemberLine[];
  vgirders: MemberLine[];
  /** Stiffener positions taken by a vertical girder at the same x (EQ-W20); those stiffeners are omitted. */
  replacedStiffeners_mm: number[];
  /** Plating outboard of the outer pressure strips (across the pressure direction): delivered directly to the boundary. */
  edge: { lo: [number, number]; hi: [number, number]; areaLo: number; areaHi: number };
  /** Crossings dropped because they fall within MIN_SEGMENT_MM of a member end at the boundary. */
  droppedCrossings: { a: string; b: string }[];
}

/** Crossings closer than this to a member end (mm) are not connected: the members meet at the boundary. */
export const MIN_SEGMENT_MM = 1;

/** Stiffener x-positions for the boundary (no validation of other inputs). */
export function stiffenerPositions(inp: ProjectInputs): number[] {
  const bd = inp.boundary;
  const s = inp.stiffeners.spacing_mm;
  if (!(s > 0)) return [];
  if (bd.shape === 'rectangle') {
    if (!(bd.width_mm > 0)) return [];
    const n = Math.max(Math.ceil(bd.width_mm / s - 1e-9) - 1, 0);
    return Array.from({ length: n }, (_, i) => (i + 1) * s);
  }
  const R = bd.radius_mm;
  if (!(R > 0)) return [];
  const lim = R * (1 - 1e-9);
  const xs: number[] = [];
  const start = bd.stiffenerOnCentreline ? 0 : s / 2;
  for (let x = start; x < lim; x += s) {
    xs.push(x);
    if (x > 0) xs.unshift(-x);
  }
  return xs;
}

/** Largest pitch of the transverse stiffeners actually placed (bays are divided equally), or null. */
export function transversePitch(inp: ProjectInputs): number | null {
  const t = inp.transverses;
  if (!t) return null;
  const ys = transversePositions(inp);
  if (!ys.length) return null;
  const bd = inp.boundary;
  const lo = bd.shape === 'rectangle' ? 0 : -bd.radius_mm;
  const hi = bd.shape === 'rectangle' ? bd.span_mm : bd.radius_mm;
  const lines = [lo, ...ys, ...(inp.girders ? inp.girders.positions_mm : []), hi].sort((a, b) => a - b);
  return Math.max(...lines.slice(1).map((y, i) => y - lines[i]!));
}

/** Family the plating spans to (P-05). 'auto' (P-23, engineering idealisation): the closer-spaced
 *  family, i.e. the short side of the plate bay, which carries most of a long panel's load; a tie
 *  goes to the stiffeners. */
export function resolvePlateSpansTo(inp: ProjectInputs): 'stiffeners' | 'transverses' {
  if (!inp.transverses) return 'stiffeners';
  if (inp.plateSpansTo !== 'auto') return inp.plateSpansTo;
  const tp = transversePitch(inp);
  return tp !== null && tp < inp.stiffeners.spacing_mm ? 'transverses' : 'stiffeners';
}

/** Transverse y-positions: each bay between girders (or a girder and the boundary) is divided
 *  into equal parts no longer than the transverse spacing. */
export function transversePositions(inp: ProjectInputs): number[] {
  return transverseBays(inp).flatMap((bay) => bay.ys);
}

/** The bays between girders (or a girder and the boundary) and the transverses placed in each:
 *  n = ⌈(b − a)/spacing⌉ − 1 at equal pitch, so a bay no longer than the spacing gets none. */
export function transverseBays(inp: ProjectInputs): { a: number; b: number; ys: number[] }[] {
  const t = inp.transverses;
  if (!t || !(t.spacing_mm > 0)) return [];
  const bd = inp.boundary;
  const lo = bd.shape === 'rectangle' ? 0 : -bd.radius_mm;
  const hi = bd.shape === 'rectangle' ? bd.span_mm : bd.radius_mm;
  if (!(hi > lo)) return [];
  const lines = [lo, ...(inp.girders ? [...inp.girders.positions_mm].sort((a, b) => a - b) : []), hi];
  const bays: { a: number; b: number; ys: number[] }[] = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    const a = lines[i]!;
    const b = lines[i + 1]!;
    const n = Math.max(Math.ceil((b - a) / t.spacing_mm - 1e-9) - 1, 0);
    bays.push({ a, b, ys: Array.from({ length: n }, (_, j) => a + ((b - a) * (j + 1)) / (n + 1)) });
  }
  return bays;
}

/**
 * Build the plan layout. Assumes the scalar inputs have been validated (positive dimensions,
 * girder positions inside the boundary); remaining geometric problems throw GeometryError.
 */
export function buildLayout(inp: ProjectInputs): Layout {
  const bd = inp.boundary;
  const vgx = inp.vgirders ? [...inp.vgirders.positions_mm].sort((a, b) => a - b) : [];
  const onGirder = (x: number) => vgx.some((g) => Math.abs(g - x) < MIN_SEGMENT_MM);
  const allXs = stiffenerPositions(inp);
  const xs = allXs.filter((x) => !onGirder(x));
  const replacedStiffeners_mm = allXs.filter(onGirder);
  if (xs.length === 0) throw new GeometryError('No stiffener fits inside the boundary at this spacing (or every stiffener position is taken by a vertical girder).');
  const circle = bd.shape === 'circle';
  const R = circle ? bd.radius_mm : null;
  const xMin = circle ? -R! : 0;
  const xMax = circle ? R! : bd.width_mm;
  const yMin = circle ? -R! : 0;
  const yMax = circle ? R! : bd.span_mm;
  const area = circle ? Math.PI * R! * R! : bd.width_mm * bd.span_mm;
  const pressureDir: 'v' | 'h' = resolvePlateSpansTo(inp) === 'transverses' ? 'h' : 'v';
  const gys = inp.girders ? [...inp.girders.positions_mm].sort((a, b) => a - b) : [];
  const tys = transversePositions(inp);

  const extent = (dir: 'v' | 'h', pos: number): [number, number] => {
    if (circle) {
      const h = chord(R!, pos) / 2;
      return [-h, h];
    }
    return dir === 'v' ? [0, bd.span_mm] : [0, bd.width_mm];
  };
  const names = familyWords(planeOf(inp.structureType));
  const members: MemberLine[] = [];
  const add = (family: Family, dir: 'v' | 'h', pos: number, k: number) => {
    const [s0, s1] = extent(dir, pos);
    members.push({ id: members.length, family, k, name: `${names[family].one} ${k}`, dir, pos, s0, s1, span: s1 - s0, b: NaN, strip: null, crossings: [] });
  };
  xs.forEach((x, i) => add('stiffener', 'v', x, i + 1));
  tys.forEach((y, i) => add('transverse', 'h', y, i + 1));
  gys.forEach((y, i) => add('girder', 'h', y, i + 1));
  vgx.forEach((x, i) => add('vgirder', 'v', x, i + 1));

  // Attached breadth: half-way to the neighbouring parallel members (or the boundary).
  for (const dir of ['v', 'h'] as const) {
    const par = members.filter((m) => m.dir === dir).sort((a, b) => a.pos - b.pos);
    const [lo, hi] = dir === 'v' ? [xMin, xMax] : [yMin, yMax];
    const lines = [lo, ...par.map((m) => m.pos), hi];
    par.forEach((m, i) => (m.b = (lines[i + 2]! - lines[i]!) / 2));
  }

  // Pressure strips across the pressure direction.
  const pm = members.filter((m) => m.dir === pressureDir).sort((a, b) => a.pos - b.pos);
  const [plo, phi] = pressureDir === 'v' ? [xMin, xMax] : [yMin, yMax];
  const plines = [plo, ...pm.map((m) => m.pos), phi];
  pm.forEach((m, i) => {
    const lo = (plines[i]! + plines[i + 1]!) / 2;
    const hi = (plines[i + 1]! + plines[i + 2]!) / 2;
    const a = circle ? stripArea(R!, lo, hi) : (hi - lo) * m.span;
    m.strip = { lo, hi, area: a, bEq: circle ? a / m.span : hi - lo };
  });

  // Crossings between vertical and horizontal members (EQ-32).
  const droppedCrossings: Layout['droppedCrossings'] = [];
  for (const v of members.filter((m) => m.dir === 'v'))
    for (const h of members.filter((m) => m.dir === 'h')) {
      const dv = Math.min(h.pos - v.s0, v.s1 - h.pos);
      const dh = Math.min(v.pos - h.s0, h.s1 - v.pos);
      if (!(dv > 0 && dh > 0)) continue;
      if (Math.min(dv, dh) < MIN_SEGMENT_MM) {
        droppedCrossings.push({ a: v.name, b: h.name });
        continue;
      }
      v.crossings.push(h.id);
      h.crossings.push(v.id);
    }
  for (const m of members) m.crossings.sort((a, b) => members[a]!.pos - members[b]!.pos);

  const first = pm[0]!.strip!;
  const last = pm[pm.length - 1]!.strip!;
  const lo: [number, number] = [plo, first.lo];
  const hi: [number, number] = [last.hi, phi];
  const otherLen = pressureDir === 'v' ? yMax - yMin : xMax - xMin;
  const edgeArea = (a: number, b: number) => (circle ? stripArea(R!, a, b) : (b - a) * otherLen);
  return {
    shape: bd.shape,
    R,
    xMin,
    xMax,
    yMin,
    yMax,
    area,
    names,
    pressureDir,
    members,
    stiffeners: members.filter((m) => m.family === 'stiffener'),
    transverses: members.filter((m) => m.family === 'transverse'),
    girders: members.filter((m) => m.family === 'girder'),
    vgirders: members.filter((m) => m.family === 'vgirder'),
    replacedStiffeners_mm,
    edge: { lo, hi, areaLo: edgeArea(...lo), areaHi: edgeArea(...hi) },
    droppedCrossings,
  };
}

/** Plan point of a position s (from end A) along a member. */
export function planPoint(m: MemberLine, s: number): { x: number; y: number } {
  return m.dir === 'v' ? { x: m.pos, y: m.s0 + s } : { x: m.s0 + s, y: m.pos };
}
