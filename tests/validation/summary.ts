// Compact, rounded summary of a run for regression snapshots. Rounded to 4 significant figures so
// that floating-point noise does not trip the snapshot but any real change in results does.
import type { CalcResult } from '../../src/engine/run';

const sig = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(4)) : x);

export function summary(r: CalcResult) {
  const byMember = new Map<string, number>();
  for (const c of r.checks) byMember.set(c.target, Math.max(byMember.get(c.target) ?? 0, c.U));
  return {
    status: r.status,
    verdict: r.verdict,
    governing: r.governing && { target: r.governing.target, id: r.governing.id, U: sig(r.governing.U) },
    memberMaxU: Object.fromEntries([...byMember].map(([k, v]) => [k, sig(v)])),
    maxDeflection_mm: sig(Math.max(0, ...r.members.map((m) => Math.abs(m.sol.vmax.value)))),
    methodA: r.comparison && {
      levels: r.comparison.levels,
      basis: r.comparison.orderBasis,
      rows: r.comparison.rows.map((x) => [x.member, sig(x.UA), sig(x.UB)]),
    },
    methodsCAB: r.methods?.rows.map((x) => [x.member, sig(x.UC), sig(x.UA), sig(x.UB)]),
    ledger_kN: r.ledger.map((l) => [l.label, sig(l.value_N / 1000)]),
    warnings: [...new Set(r.warnings.map((w) => w.id))].sort(),
    audits: r.audits.every((a) => a.pass),
    mass_kg: sig(r.mass.total_kg),
  };
}
