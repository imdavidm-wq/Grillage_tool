// Word (.docx) export of the calculation report (feedback round 1). The report body HTML from
// report.ts is converted element by element into WordprocessingML (ECMA-376): headings, paragraphs,
// tables, lists, and equations as native Word equations (OMML, converted from the report's MathML).
// Figures (PNG) are embedded after the summary. One source of content, so the HTML and Word
// reports show the same numbers. No external library: the package is written by zip.ts.

import { makeZip } from './zip';
import { parseHtml, textOf, type HNode } from './htmlTree';

export interface DocxFigure {
  title: string;
  png: Uint8Array;
  widthPx: number;
  heightPx: number;
}

type El = Extract<HNode, { tag: string }>;
const isEl = (n: HNode): n is El => 'tag' in n;
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cls = (n: El) => (n.attrs.class ?? '').split(/\s+/);

interface Fmt {
  b?: boolean;
  i?: boolean;
  vert?: 'subscript' | 'superscript';
  mono?: boolean;
  color?: string;
  size?: number; // half-points
}

function run(text: string, f: Fmt): string {
  if (!text) return '';
  const pr = [
    f.b ? '<w:b/>' : '',
    f.i ? '<w:i/>' : '',
    f.mono ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '',
    f.color ? `<w:color w:val="${f.color}"/>` : '',
    f.size ? `<w:sz w:val="${f.size}"/><w:szCs w:val="${f.size}"/>` : '',
    f.vert ? `<w:vertAlign w:val="${f.vert}"/>` : '',
  ].join('');
  return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
}

// ---- MathML → OMML ------------------------------------------------------------------------
function mRun(text: string, plain: boolean): string {
  return `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<m:t xml:space="preserve">${xml(text)}</m:t></m:r>`;
}
function omml(n: HNode): string {
  if (!isEl(n)) return n.text.trim() ? mRun(n.text, true) : '';
  const kids = n.children.filter((c) => isEl(c) || c.text.trim());
  const k = (i: number) => (kids[i] ? omml(kids[i]!) : '');
  const all = () => kids.map(omml).join('');
  switch (n.tag) {
    case 'math':
    case 'mrow':
    case 'mstyle':
      return all();
    case 'mi': {
      const t = textOf(n);
      return mRun(t, t.length > 1 || n.attrs.mathvariant === 'normal');
    }
    case 'mn':
    case 'mo':
    case 'mtext':
      return mRun(textOf(n), true);
    case 'mspace':
      return mRun(' ', true);
    case 'mfrac':
      return `<m:f><m:num>${k(0)}</m:num><m:den>${k(1)}</m:den></m:f>`;
    case 'msub':
      return `<m:sSub><m:e>${k(0)}</m:e><m:sub>${k(1)}</m:sub></m:sSub>`;
    case 'msup':
      return `<m:sSup><m:e>${k(0)}</m:e><m:sup>${k(1)}</m:sup></m:sSup>`;
    case 'msubsup':
      return `<m:sSubSup><m:e>${k(0)}</m:e><m:sub>${k(1)}</m:sub><m:sup>${k(2)}</m:sup></m:sSubSup>`;
    case 'msqrt':
      return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${all()}</m:e></m:rad>`;
    case 'mover':
      return `<m:acc><m:accPr><m:chr m:val="${xml(kids[1] ? textOf(kids[1]) : '¯')}"/></m:accPr><m:e>${k(0)}</m:e></m:acc>`;
    default:
      return all();
  }
}

// ---- Inline content ------------------------------------------------------------------------
const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'table', 'ul', 'ol', 'li', 'pre', 'header', 'main', 'section', 'tr', 'td', 'th', 'thead', 'tbody']);

function inline(n: HNode, f: Fmt): string {
  if (!isEl(n)) return run(n.text.replace(/\s+/g, ' '), f);
  const sub = (g: Fmt) => n.children.map((c) => inline(c, g)).join('');
  switch (n.tag) {
    case 'math':
      return `<m:oMath>${omml(n)}</m:oMath>`;
    case 'b':
    case 'strong':
      return sub({ ...f, b: true });
    case 'i':
    case 'em':
      return sub({ ...f, i: true });
    case 'sub':
      return sub({ ...f, vert: 'subscript' });
    case 'sup':
      return sub({ ...f, vert: 'superscript' });
    case 'code':
      return sub({ ...f, mono: true });
    case 'br':
      return '<w:r><w:br/></w:r>';
    case 'span':
      if (cls(n).includes('cat')) return run(` [${textOf(n)}] `, { ...f, color: '666666', size: 16 });
      return sub(f);
    case 'style':
    case 'script':
    case 'title':
      return '';
    default:
      return sub(f);
  }
}

// ---- Blocks --------------------------------------------------------------------------------
interface Ctx {
  figures: DocxFigure[];
  figuresDone: boolean;
  nextId: number;
  rels: string[];
}

function para(content: string, style?: string, extra = ''): string {
  const pPr = style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : '';
  return `<w:p>${pPr}${content}</w:p>`;
}

function figureXml(fig: DocxFigure, ctx: Ctx): string {
  const id = ctx.nextId++;
  const rid = `rIdImg${id}`;
  ctx.rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figure${id}.png"/>`);
  const cx = Math.round(6.2 * 914400);
  const cy = Math.round((cx * fig.heightPx) / Math.max(1, fig.widthPx));
  const drawing = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="figure${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  return para(drawing, undefined, '<w:jc w:val="center"/>') + para(run(fig.title, { i: true }), 'Caption');
}

function figuresBlock(ctx: Ctx): string {
  if (ctx.figuresDone || !ctx.figures.length) return '';
  ctx.figuresDone = true;
  return para(run('Figures', {}), 'Heading2') + ctx.figures.map((f) => figureXml(f, ctx)).join('');
}

function table(n: El, ctx: Ctx): string {
  const rows: El[] = [];
  const collect = (x: El) => x.children.filter(isEl).forEach((c) => (c.tag === 'tr' ? rows.push(c) : ['thead', 'tbody', 'tfoot'].includes(c.tag) && collect(c)));
  collect(n);
  const cellsOf = (r: El) => r.children.filter(isEl).filter((c) => c.tag === 'td' || c.tag === 'th');
  const nCols = Math.max(1, ...rows.map((r) => cellsOf(r).reduce((a, c) => a + Math.max(1, Number(c.attrs.colspan) || 1), 0)));
  const total = 9638; // text width of A4 with 2 cm margins, twips
  const colW = Math.floor(total / nCols);
  const grid = `<w:tblGrid>${Array.from({ length: nCols }, () => `<w:gridCol w:w="${colW}"/>`).join('')}</w:tblGrid>`;
  const b = '<w:top w:val="single" w:sz="4" w:color="AAAAAA"/><w:left w:val="single" w:sz="4" w:color="AAAAAA"/><w:bottom w:val="single" w:sz="4" w:color="AAAAAA"/><w:right w:val="single" w:sz="4" w:color="AAAAAA"/><w:insideH w:val="single" w:sz="4" w:color="AAAAAA"/><w:insideV w:val="single" w:sz="4" w:color="AAAAAA"/>';
  const tblPr = `<w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${b}</w:tblBorders><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
  const trs = rows
    .map((r) => {
      const gov = cls(r).includes('gov');
      const tcs = cellsOf(r)
        .map((c) => {
          const span = Math.max(1, Number(c.attrs.colspan) || 1);
          const shade = c.tag === 'th' ? 'F2F2F2' : gov ? 'FFF4CE' : '';
          const tcPr = `<w:tcPr><w:tcW w:w="${colW * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ''}</w:tcPr>`;
          const body = blocks(c.children, ctx, { b: c.tag === 'th', size: 18 }) || para('');
          return `<w:tc>${tcPr}${body}</w:tc>`;
        })
        .join('');
      return `<w:tr>${tcs}</w:tr>`;
    })
    .join('');
  return `<w:tbl>${tblPr}${grid}${trs}</w:tbl>${para('', undefined, '<w:spacing w:after="0"/>')}`;
}

function blocks(nodes: HNode[], ctx: Ctx, f: Fmt = {}): string {
  let out = '';
  let buf = '';
  const flush = (style?: string, extra = '') => {
    if (buf.replace(/<[^>]+>/g, '').trim() || buf.includes('<m:oMath>') || buf.includes('<w:drawing>')) out += para(buf, style, extra);
    buf = '';
  };
  for (const n of nodes) {
    if (!isEl(n) || !BLOCK.has(n.tag)) {
      buf += inline(n, f);
      continue;
    }
    flush();
    const c = cls(n);
    switch (n.tag) {
      case 'h1':
        out += para(n.children.map((x) => inline(x, {})).join(''), 'Title');
        break;
      case 'h2':
        if (/^\s*2\b/.test(textOf(n))) out += figuresBlock(ctx);
        out += para(n.children.map((x) => inline(x, {})).join(''), 'Heading2');
        break;
      case 'h3':
      case 'h4':
        out += para(n.children.map((x) => inline(x, {})).join(''), 'Heading3');
        break;
      case 'table':
        out += table(n, ctx);
        break;
      case 'ul':
      case 'ol':
        n.children.filter(isEl).forEach((li, i) => (out += para(run(n.tag === 'ol' ? `${i + 1}. ` : '• ', f) + li.children.map((x) => inline(x, f)).join(''), undefined, '<w:ind w:left="360" w:hanging="240"/>')));
        break;
      case 'pre':
        for (const line of textOf(n).split('\n')) out += para(run(line, { mono: true, size: 15 }), undefined, '<w:spacing w:after="0" w:line="220" w:lineRule="auto"/>');
        break;
      default: {
        // div / p / section: a paragraph of its inline content, or recurse if it holds blocks.
        const hasBlock = n.children.some((x) => isEl(x) && BLOCK.has(x.tag));
        if (hasBlock) {
          out += blocks(n.children, ctx, f);
          break;
        }
        const content = n.children.map((x) => inline(x, f)).join('');
        if (c.includes('eq')) out += para(content, undefined, '<w:ind w:left="567"/><w:spacing w:after="40"/>');
        else if (c.includes('step-h')) out += para(content, undefined, '<w:keepNext/><w:spacing w:before="160" w:after="40"/>');
        else if (c.includes('note') || c.includes('src') || c.includes('small')) out += para(n.children.map((x) => inline(x, { ...f, size: 17, color: '444444' })).join(''), undefined, '<w:spacing w:after="60"/>');
        else if (c.includes('verdict') || c.includes('banner')) out += para(n.children.map((x) => inline(x, { ...f, b: true, size: 28 })).join(''), undefined, '<w:jc w:val="center"/>');
        else out += para(content);
      }
    }
  }
  flush();
  return out;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="center"/><w:spacing w:after="200"/></w:pPr><w:rPr><w:sz w:val="18"/></w:rPr></w:style>
</w:styles>`;

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

/** Build the .docx package from the report body HTML. */
export function buildDocx(bodyHtml: string, opts: { title: string; figures?: DocxFigure[] }): Uint8Array {
  const ctx: Ctx = { figures: opts.figures ?? [], figuresDone: false, nextId: 1, rels: [] };
  let body = blocks(parseHtml(bodyHtml), ctx);
  body += figuresBlock(ctx);
  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`;
  const enc = new TextEncoder();
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${ctx.rels.join('')}</Relationships>`;
  const files = [
    {
      name: '[Content_Types].xml',
      data: enc.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
      ),
    },
    {
      name: '_rels/.rels',
      data: enc.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
      ),
    },
    {
      name: 'docProps/core.xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(opts.title)}</dc:title><dc:creator>Grillage Tool</dc:creator></cp:coreProperties>`,
      ),
    },
    { name: 'word/document.xml', data: enc.encode(document) },
    { name: 'word/styles.xml', data: enc.encode(STYLES) },
    { name: 'word/_rels/document.xml.rels', data: enc.encode(rels) },
    ...(opts.figures ?? []).map((f, i) => ({ name: `word/media/figure${i + 1}.png`, data: f.png })),
  ];
  return makeZip(files);
}
