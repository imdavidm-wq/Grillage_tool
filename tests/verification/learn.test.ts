// Learning mode coverage: every warning and audit the engine can raise has an explanation, and the
// tour only points at entries that exist.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEARN, TOUR } from '../../src/ui/learn/content';

it('every EQ-W warning and AUD audit raised in run.ts has a learning entry', () => {
  const src = readFileSync('src/engine/run.ts', 'utf8');
  const ids = new Set([...src.matchAll(/id: '((?:EQ-W|AUD-)\d+)'/g)].map((m) => m[1]!));
  expect(ids.size).toBeGreaterThan(20);
  for (const id of ids) expect(LEARN[id], id).toBeDefined();
});

it('every tour step has content', () => {
  for (const s of TOUR) expect(LEARN[s.id], s.id).toBeDefined();
});

it('no entry claims a page for a reference that is not held without TO CONFIRM', () => {
  for (const [id, e] of Object.entries(LEARN))
    if (e.read && /R-(HP|CLARK65|TSOM)\b/.test(e.read)) expect(e.read, id).toMatch(/TO CONFIRM/);
});
