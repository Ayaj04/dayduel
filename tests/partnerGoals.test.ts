import test from 'node:test';
import assert from 'node:assert/strict';
import { partnerGoalMetrics, partnerLoggedTime } from '../src/lib/partnerGoals.ts';
import type { Breakdown } from '../src/types/db.ts';

const goal = (
  value: number,
  target: number,
  direction: Breakdown['direction'] = 'at_least',
): Breakdown => ({
  activity_id: 'study',
  name: 'Study',
  category: 'study',
  unit: 'minutes',
  direction,
  value,
  target,
  met: value >= target,
  points: 0,
});

test('legacy partial progress uses actual quantities', () => {
  const metrics = partnerGoalMetrics(goal(241, 540), false);
  assert.equal(metrics.percent, 45);
  assert.equal(metrics.remaining, 299);
});

test('at-most goals show usage and remaining allowance, not completion percentage', () => {
  const metrics = partnerGoalMetrics(goal(35, 60, 'at_most'), false);
  assert.equal(metrics.percent, null);
  assert.equal(metrics.remaining, 25);
  assert.equal(metrics.status, 'Within limit so far');
  assert.equal(partnerGoalMetrics(goal(65, 60, 'at_most'), false).status, 'Limit exceeded');
  assert.equal(
    partnerGoalMetrics({ ...goal(0, 60, 'at_most'), recorded: false }, false).status,
    'Not recorded',
  );
  assert.equal(
    partnerGoalMetrics({ ...goal(0, 60, 'at_most'), recorded: true }, false).status,
    'Zero activity confirmed',
  );
});

test('logged times use the activity owner timezone', () => {
  assert.match(partnerLoggedTime('2026-12-17T00:00:00Z', 'Asia/Kolkata'), /5:30/);
});
