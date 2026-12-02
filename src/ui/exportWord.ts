// Word export in the browser: draws the figures (plan, load path, deflection contour) to PNG and
// builds the .docx from the same report body as the HTML report.
import { h, render } from 'preact';
import type { CalcResult } from '../engine/run';
import { reportBody } from '../report/report';
import { buildDocx, type DocxFigure } from '../report/docx';
import { deflectionField } from '../engine/field';
import { PlanView } from './drawings';
import { LoadPathDiagram } from './LoadPathDiagram';
import { paintContour, contourGeometry } from './PostProcessView';

const SCALE = 2;

async function canvasPng(cv: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('could not encode the figure');
  return new Uint8Array(await blob.arrayBuffer());
}

/** Rasterise an SVG element (rendered by our own components) to PNG. */
async function svgPng(svg: SVGSVGElement, title: string): Promise<DocxFigure> {
  const vb = svg.viewBox.baseVal;
  const w = vb && vb.width ? vb.width : 760;
  const hgt = vb && vb.height ? vb.height : 500;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(hgt));
  clone.setAttribute('style', 'font-family: Segoe UI, Arial, sans-serif; background: #fff');
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error(`could not draw ${title}`));
    img.src = src;
  });
  const cv = document.createElement('canvas');
  cv.width = w * SCALE;
  cv.height = hgt * SCALE;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0, cv.width, cv.height);
  return { title, png: await canvasPng(cv), widthPx: w, heightPx: hgt };
}

async function figures(r: CalcResult): Promise<DocxFigure[]> {
  const out: DocxFigure[] = [];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px';
  document.body.appendChild(host);
  try {
    render(h(PlanView, { r, colourByU: true }), host);
    const plan = host.querySelector('svg');
    if (plan) out.push(await svgPng(plan, 'Figure 1 – Plan: members by family (line width ∝ relative I), coloured by utilisation'));
    render(h(LoadPathDiagram, { r }), host);
    const lp = host.querySelector('svg');
    if (lp) out.push(await svgPng(lp, 'Figure 2 – Load path: band width ∝ load (Method B ledger)'));
    render(null, host);
    const f = deflectionField(r, { plate: true });
    if (f) {
      const cv = document.createElement('canvas');
      paintContour(cv, r, f, 'sequential', Math.max(Math.abs(f.max.w), 1e-12), SCALE);
      const { W, H } = contourGeometry(r);
      out.push({ title: `Figure 3 – Deflection |w|, light = 0 to dark = ${f.max.w.toFixed(2)} mm (plotting interpolation EQ-N5, not FE)`, png: await canvasPng(cv), widthPx: W, heightPx: H });
    }
  } finally {
    render(null, host);
    host.remove();
  }
  return out;
}

export async function exportWord(r: CalcResult, fileName: string): Promise<void> {
  let figs: DocxFigure[] = [];
  try {
    figs = await figures(r);
  } catch (e) {
    console.warn('Figures left out of the Word report:', e);
  }
  const bytes = buildDocx(reportBody(r, new Date()), { title: r.inputs.title, figures: figs });
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
