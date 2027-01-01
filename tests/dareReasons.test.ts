import test from 'node:test';
import assert from 'node:assert/strict';
import { explainDareReason, type DareReasonSummary } from '../src/lib/dareReasons.ts';

const summary: DareReasonSummary = {
  summary_date: '2026-12-22',
  day_status: 'partial',
  is_closed: true,
  goals_total: 4,
  goals_met: 1,
  breakdown: [
    {
      activity_id: 'study',
      name: 'Study',
      category: 'reading',
      unit: 'minutes',
      direction: 'at_least',
      target: 60,
      value: 20,
      met: false,
      points: 0,
    },
    {
      activity_id: 'gaming',
      name: 'Gaming',
      category: 'gaming',
      unit: 'minutes',
      direction: 'at_most',
      target: 30,
      value: 45,
      met: false,
      points: 0,
    },
    {
      activity_id: 'sleep',
      name: 'Sleep on time',
      category: 'sleep',
      unit: 'boolean',
      direction: 'at_least',
      target: 1,
      value: 0,
      met: false,
      points: 0,
    },
    {
      activity_id: 'exercise',
      name: 'Exercise',
      category: 'exercise',
      unit: 'minutes',
      direction: 'at_least',
      target: 20,
      value: 20,
      met: true,
      points: 20,
    },
  ],
};

test('dare reason reports the closed day and only unmet goals', () => {
  const reason = explainDareReason(summary);
  assert.equal(reason.headline, '3 of 4 daily goals not met');
  assert.deepEqual(reason.details, [
    'Study: 20 of 60 minutes',
    'Gaming: 45 minutes logged (30-minute limit)',
    'Sleep on time: not completed',
  ]);
});

test('unconfirmed limit has a distinct reason from exceeding it', () => {
  const reason = explainDareReason({
    ...summary,
    day_status: 'missed',
    goals_total: 1,
    goals_met: 0,
    breakdown: [{ ...summary.breakdown[1]!, value: 0, recorded: false }],
  });
  assert.deepEqual(reason.details, ['Gaming: no check-in to confirm the limit']);
});

test('missing, open and winning days do not invent a missed-goal explanation', () => {
  for (const value of [
    null,
    { ...summary, is_closed: false },
    { ...summary, day_status: 'won' as const },
  ]) {
    const reason = explainDareReason(value);
    assert.match(reason.headline, /unavailable/);
    assert.deepEqual(reason.details, []);
  }
});
