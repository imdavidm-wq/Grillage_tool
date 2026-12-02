// Word export (class N): the .docx package is a valid stored ZIP, its XML parts are well formed,
// and the document carries the same report content (sections, checks, ledger, equations).
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { reportBody } from '../../src/report/report';
import { buildDocx } from '../../src/report/docx';
import { readStoredZip, makeZip, crc32 } from '../../src/report/zip';
import { exampleInputs, exampleWithGirder, exampleMajorBulkheadThreeLevel } from '../../src/engine/example';

/** Well-formedness: every start tag closed in order; no stray '<' or '&' in text. */
function wellFormed(x: string): string | null {
  const stack: string[] = [];
  const body = x.replace(/^<\?xml[^>]*\?>\s*/, '');
  const re = /<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>|([^<]+)|(<)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m[6]) return `stray '<' at ${m.index}`;
    if (m[5] !== undefined) {
      if (/&(?!(amp|lt|gt|quot|apos);)/.test(m[5])) return `bad entity near ${m[5].slice(0, 40)}`;
      continue;
    }
    if (m[1]) {
      if (stack.pop() !== m[2]) return `mismatched </${m[2]}> at ${m.index}`;
    } else if (!m[4]) stack.push(m[2]!);
  }
  return stack.length ? `unclosed <${stack[stack.length - 1]}>` : null;
}

describe('ZIP writer', () => {
  it('CRC-32 of "123456789" is 0xCBF43926 (standard check value)', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('round-trips entries', () => {
    const e = [{ name: 'a.txt', data: new TextEncoder().encode('hello') }, { name: 'b/c.xml', data: new Uint8Array([1, 2, 3]) }];
    const back = readStoredZip(makeZip(e));
    expect(back.map((x) => x.name)).toEqual(['a.txt', 'b/c.xml']);
    expect([...back[1]!.data]).toEqual([1, 2, 3]);
  });
});

for (const [name, make] of [['one level', exampleInputs], ['with girder', exampleWithGirder], ['three levels, circle', exampleMajorBulkheadThreeLevel]] as const)
  describe(`Word report: ${name}`, () => {
    const r = runCalculation(make());
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const zip = buildDocx(reportBody(r, new Date('2026-11-30T00:00:00Z')), { title: r.inputs.title, figures: [{ title: 'Figure 1 – plan', png, widthPx: 760, heightPx: 540 }] });
    const parts = new Map(readStoredZip(zip).map((e) => [e.name, e.data]));
    const doc = new TextDecoder().decode(parts.get('word/document.xml'));
    it('has the package parts Word needs', () => {
      for (const p of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', 'word/media/figure1.png'])
        expect(parts.has(p), p).toBe(true);
    });
    it('every XML part is well formed', () => {
      for (const [n, d] of parts) if (n.endsWith('.xml') || n.endsWith('.rels')) expect(wellFormed(new TextDecoder().decode(d)), n).toBeNull();
    });
    it('carries the report sections, every check target, the ledger and native equations', () => {
      const text = doc.replace(/<[^>]+>/g, '');
      for (const h of ['1 Summary', '2 Method', '3 Inputs', '5 Calculations', '6 Checks', '7 Audit checks', '8 Warnings', '9 Equation register', 'Load path ledger', 'Figures']) expect(text).toContain(h);
      for (const c of r.checks) expect(text).toContain(c.target);
      for (const l of r.ledger) expect(text).toContain(l.label);
      expect(doc).toContain('<m:oMath>');
      expect(doc).toContain('<m:f>');
      expect(doc).toContain('r:embed="rIdImg1"');
    });
    it('every table cell holds a paragraph', () => {
      expect(doc).not.toMatch(/<w:tc>(<w:tcPr>.*?<\/w:tcPr>)?<\/w:tc>/);
    });
  });
