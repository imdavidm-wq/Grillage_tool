// Comma-separated position lists (girder and vertical-girder positions). Empty entries — a trailing
// comma while typing, or a double comma — are ignored, so typing "1000," never produces an input
// error; only an entry that is not a number is reported.

export type ParsedList = { ok: true; values: number[] } | { ok: false; bad: string };

export function parsePositions(text: string): ParsedList {
  const values: number[] = [];
  for (const raw of text.split(',')) {
    // Accept the typographic minus (−) as well as the hyphen.
    const x = raw.trim().replace(/−/g, '-');
    if (x === '') continue;
    const v = Number(x);
    if (!Number.isFinite(v)) return { ok: false, bad: raw.trim() };
    values.push(v);
  }
  return { ok: true, values };
}
