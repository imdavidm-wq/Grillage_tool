// Minimal TeX-subset → MathML converter for calculation steps (proposal 01 §14: native MathML,
// no math library, no network). Supported: \frac, \sqrt, ^, _, \bar, \text, \left/\right,
// \cdot, \times, \sum, \min, \langle, \rangle, \sqrt, Greek letters, \, (thin space).

const SYMBOLS: Record<string, { tag: 'mi' | 'mo'; text: string }> = {
  cdot: { tag: 'mo', text: '·' },
  times: { tag: 'mo', text: '×' },
  sum: { tag: 'mo', text: '∑' },
  Sigma: { tag: 'mi', text: 'Σ' },
  Delta: { tag: 'mi', text: 'Δ' },
  lambda: { tag: 'mi', text: 'λ' },
  phi: { tag: 'mi', text: 'φ' },
  approx: { tag: 'mo', text: '≈' },
  langle: { tag: 'mo', text: '⟨' },
  rangle: { tag: 'mo', text: '⟩' },
  min: { tag: 'mi', text: 'min' },
  max: { tag: 'mi', text: 'max' },
  alpha: { tag: 'mi', text: 'α' },
  beta: { tag: 'mi', text: 'β' },
  gamma: { tag: 'mi', text: 'γ' },
  delta: { tag: 'mi', text: 'δ' },
  eta: { tag: 'mi', text: 'η' },
  theta: { tag: 'mi', text: 'θ' },
  nu: { tag: 'mi', text: 'ν' },
  rho: { tag: 'mi', text: 'ρ' },
  sigma: { tag: 'mi', text: 'σ' },
  tau: { tag: 'mi', text: 'τ' },
  pi: { tag: 'mi', text: 'π' },
  le: { tag: 'mo', text: '≤' },
  ge: { tag: 'mo', text: '≥' },
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

class Parser {
  i = 0;
  constructor(private readonly s: string) {}

  parseSeq(stop: string | null): string {
    const out: string[] = [];
    while (this.i < this.s.length) {
      const c = this.s[this.i]!;
      if (stop !== null && c === stop) break;
      if (c === '\\' && this.s.startsWith('\\right', this.i)) break;
      let atom = this.parseAtom();
      if (atom === null) continue;
      // postfix sub/superscripts
      let sub: string | null = null;
      let sup: string | null = null;
      for (;;) {
        this.skipSpace();
        const d = this.s[this.i];
        if (d === '_' && sub === null) {
          this.i++;
          sub = this.parseArg();
        } else if (d === '^' && sup === null) {
          this.i++;
          sup = this.parseArg();
        } else break;
      }
      if (sub !== null && sup !== null) atom = `<msubsup>${atom}${sub}${sup}</msubsup>`;
      else if (sub !== null) atom = `<msub>${atom}${sub}</msub>`;
      else if (sup !== null) atom = `<msup>${atom}${sup}</msup>`;
      out.push(atom);
    }
    return out.length === 1 ? out[0]! : `<mrow>${out.join('')}</mrow>`;
  }

  skipSpace(): void {
    while (this.s[this.i] === ' ') this.i++;
  }

  parseArg(): string {
    this.skipSpace();
    if (this.s[this.i] === '{') {
      this.i++;
      const inner = this.parseSeq('}');
      this.i++; // consume }
      return inner;
    }
    const a = this.parseAtom();
    return a ?? '<mrow></mrow>';
  }

  parseAtom(): string | null {
    const s = this.s;
    const c = s[this.i]!;
    if (c === ' ') {
      this.i++;
      return null;
    }
    if (c === '{') {
      this.i++;
      const inner = this.parseSeq('}');
      this.i++;
      return inner;
    }
    if (c === '\\') {
      const m = /^\\([A-Za-z]+|,|;|!|\\)/.exec(s.slice(this.i));
      if (!m) {
        this.i++;
        return null;
      }
      const cmd = m[1]!;
      this.i += m[0].length;
      switch (cmd) {
        case ',':
        case ';':
          return '<mspace width="0.17em"></mspace>';
        case 'frac': {
          const num = this.parseArg();
          const den = this.parseArg();
          return `<mfrac>${num}${den}</mfrac>`;
        }
        case 'sqrt':
          return `<msqrt>${this.parseArg()}</msqrt>`;
        case 'bar': {
          // Single letter: combining macron renders reliably in browser MathML (e.g. ȳ).
          this.skipSpace();
          const single = /^\{([A-Za-z])\}/.exec(s.slice(this.i));
          if (single) {
            this.i += single[0].length;
            return `<mi>${single[1]}̄</mi>`;
          }
          return `<mover accent="true">${this.parseArg()}<mo>‾</mo></mover>`;
        }
        case 'text': {
          this.skipSpace();
          if (s[this.i] !== '{') return null;
          const end = s.indexOf('}', this.i);
          const txt = s.slice(this.i + 1, end);
          this.i = end + 1;
          return `<mtext>${escapeHtml(txt)}</mtext>`;
        }
        case 'left':
        case 'right': {
          const d = s[this.i]!;
          this.i++;
          return `<mo stretchy="true">${escapeHtml(d === '.' ? '' : d)}</mo>`;
        }
        default: {
          const sym = SYMBOLS[cmd];
          if (sym) return `<${sym.tag}>${sym.text}</${sym.tag}>`;
          return `<mi>${escapeHtml(cmd)}</mi>`;
        }
      }
    }
    const num = /^\d+(?:\.\d+)?/.exec(s.slice(this.i));
    if (num) {
      this.i += num[0].length;
      return `<mn>${num[0]}</mn>`;
    }
    const word = /^[A-Za-z]+/.exec(s.slice(this.i));
    if (word) {
      this.i += word[0].length;
      const w = word[0];
      return w.length === 1 ? `<mi>${w}</mi>` : `<mi mathvariant="normal">${w}</mi>`;
    }
    this.i++;
    const op = c === '-' ? '−' : c;
    return `<mo>${escapeHtml(op)}</mo>`;
  }
}

export function texToMathML(tex: string, display = false): string {
  const p = new Parser(tex);
  const body = p.parseSeq(null);
  return `<math${display ? ' display="block"' : ''}>${body}</math>`;
}
