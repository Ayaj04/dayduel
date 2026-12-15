import test from 'node:test';
import assert from 'node:assert/strict';
import { canViewPartnerStats } from '../src/lib/partnerVisibility.ts';

test('regular partner statistics depend on feature, pairing and sharing, not PIN state', () => {
  for (const enabled of [false, true])
    for (const paired of [false, true])
      for (const sharing of [false, true])
        assert.equal(canViewPartnerStats(enabled, paired, sharing), enabled && paired && sharing);
});
