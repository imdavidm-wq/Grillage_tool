// Plain-language meaning of each load-path ledger line (feedback round 1). Shared by the report
// table and the load-path diagram.
import type { LedgerEntry } from '../engine/run';
import type { Family, FamilyWords } from '../engine/geometry';

export function ledgerMeaning(l: LedgerEntry, names: Record<Family, FamilyWords>): string {
  const n = (f?: Family) => (f ? names[f].many : 'members');
  switch (l.kind) {
    case 'applied':
      return 'Everything put on the panel: pressure × plated area, plus equipment loads × their factors. Every other line is where this load goes.';
    case 'direct':
      return `Load that reaches the ${n(l.to)} straight from the plating strips they collect (tributary strips) and from equipment fixed to them.`;
    case 'transfer':
      return `Net force the ${n(l.from)} push onto the ${n(l.to)} at the crossings, because the ${n(l.to)} are stiffer there and hold them up. The ${n(l.to)} carry it on to the boundary.`;
    case 'boundary':
      return `Support reactions where the ${n(l.from)} end at the boundary: the load these members finally deliver to the surrounding structure.`;
    case 'edge':
      return 'Plating outside the outermost members goes straight to the boundary without loading any member.';
  }
}
