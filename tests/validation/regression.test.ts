// Regression suite (run on every `npm test`): results of the worked examples and the validation
// cases are frozen in __snapshots__/. A change in any number fails the test until the change is
// understood and the snapshot is deliberately updated (npx vitest run -u), with the reason
// recorded in references/project_notes/verification_cases.md. This guards against unintended
// changes; it is neither verification nor validation in itself.
import { describe, expect, it } from 'vitest';
import { runCalculation } from '../../src/engine/run';
import { exampleInputs, exampleWithGirder, exampleMajorBulkhead, exampleMajorBulkheadThreeLevel, exampleDeckGrillage, exampleMajorBulkheadWebs } from '../../src/engine/example';
import { sg1 } from './cases/sg1';
import { summary } from './summary';

const cases = {
  'example minor bulkhead': exampleInputs,
  'example with girder': exampleWithGirder,
  'example major bulkhead': exampleMajorBulkhead,
  'example major bulkhead, three levels': exampleMajorBulkheadThreeLevel,
  'SG-1 lateral pressure': sg1,
  'example major bulkhead with vertical webs': exampleMajorBulkheadWebs,
  'example deck grillage': exampleDeckGrillage,
};

describe('Regression snapshots', () => {
  for (const [name, make] of Object.entries(cases))
    for (const order of ['stiffness', 'declared'] as const)
      it(`${name} (load path ${order})`, () => {
        const inp = make();
        inp.loadPathOrder = order;
        expect(summary(runCalculation(inp))).toMatchSnapshot();
      });
});
