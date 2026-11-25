// V-R3 save/load round trip and invalid / incompatible files (proposal 04 §2).
import { describe, it, expect } from 'vitest';
import { serialiseProject, parseProject, SCHEMA_VERSION } from '../../src/engine/project';
import { exampleInputs } from '../../src/engine/example';
import { runCalculation } from '../../src/engine/run';

describe('V-R3 project file round trip', () => {
  it('save → load → identical inputs and identical results', () => {
    const inp = exampleInputs();
    const text = serialiseProject(inp, 'note', new Date('2026-11-25T12:00:00Z'));
    const r = parseProject(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.inputs).toEqual(inp);
    expect(r.notes).toBe('note');
    const a = runCalculation(inp);
    const b = runCalculation(r.inputs);
    expect(b.checks.map((c) => c.U)).toEqual(a.checks.map((c) => c.U));
  });
  it('file is human-readable, tagged and versioned', () => {
    const text = serialiseProject(exampleInputs());
    expect(text).toContain('"format": "grillage-tool-project"');
    expect(text).toContain(`"schemaVersion": ${SCHEMA_VERSION}`);
  });
});

describe('Invalid and incompatible files are refused with a clear error (nothing loaded partially)', () => {
  const good = JSON.parse(serialiseProject(exampleInputs()));
  const cases: [string, string, RegExp][] = [
    ['not JSON', '{oops', /Not valid JSON/],
    ['wrong format tag', JSON.stringify({ ...good, format: 'something-else' }), /Not a Grillage Tool project/],
    ['newer schema', JSON.stringify({ ...good, schemaVersion: SCHEMA_VERSION + 1 }), /newer than this application/],
    ['missing section', JSON.stringify({ ...good, inputs: { ...good.inputs, stiffeners: { ...good.inputs.stiffeners, section: undefined } } }), /section/],
    ['invalid value', JSON.stringify({ ...good, inputs: { ...good.inputs, plate: { ...good.inputs.plate, t_mm: -1 } } }), /plate\.t_mm/],
    ['old schema with no migration', JSON.stringify({ ...good, schemaVersion: 0 }), /schemaVersion/],
  ];
  for (const [name, text, msg] of cases)
    it(name, () => {
      const r = parseProject(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join(' ')).toMatch(msg);
    });
});
