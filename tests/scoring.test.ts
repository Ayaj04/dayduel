import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreDay, streak, bestStreak, weeklyPoints } from '../src/lib/scoring.ts';
import { datesToClose, shiftDate, weekStart } from '../src/lib/dates.ts';
import type { Activity, Log, Summary } from '../src/types/db.ts';
const activity = (
  id: string,
  target: number,
  weight: number,
  direction: Activity['direction'] = 'at_least',
): Activity => ({
  id,
  user_id: 'a',
  name: id,
  category: 'study',
  unit: 'minutes',
  direction,
  daily_target: target,
  points_weight: weight,
  is_active: true,
  sort_order: 0,
  created_at: '',
});
const goals = [
  activity('study', 240, 30),
  activity('exercise', 45, 20),
  activity('food', 3, 20),
  activity('gaming', 60, 10, 'at_most'),
];
const log = (activity_id: string, value: number): Log => ({
  id: `${activity_id}-${value}`,
  user_id: 'a',
  activity_id,
  value,
  log_date: '2026-12-06',
  source: 'manual',
  note: null,
  created_at: '',
});
const summary = (date: string, status: Summary['day_status'], points = 100): Summary => ({
  user_id: 'a',
  summary_date: date,
  day_status: status,
  is_closed: status !== 'open',
  goals_met: status === 'won' ? 4 : 0,
  goals_total: 4,
  points,
  base_score: points,
  reward_points: 0,
  progress_points: 0,
  completion_points: 0,
  perfect_day_bonus: 0,
  scoring_version: 1,
  performance_level: 'legacy',
  closed_at: null,
  breakdown: [],
  updated_at: '',
});
test('empty day awards no free gaming points or goal completions', () => {
  const result = scoreDay(goals, []);
  assert.equal(result.points, 0);
  assert.equal(result.goalsMet, 0);
});
test('60 study minutes scores rounded 8 study points plus 10 gaming-limit points', () => {
  const result = scoreDay(goals, [log('study', 60)]);
  assert.equal(result.points, 18);
  assert.equal(result.goalsMet, 1);
});
test('a perfect day earns 80 + 20 and never more than 100', () => {
  const result = scoreDay(goals, [log('study', 500), log('exercise', 45), log('food', 3)]);
  assert.equal(result.points, 100);
  assert.equal(result.goalsMet, 4);
});
test('gaming at target is allowed, crossing it removes both its points and the day bonus', () => {
  const full = [log('study', 240), log('exercise', 45), log('food', 3)];
  assert.equal(scoreDay(goals, [...full, log('gaming', 60)]).points, 100);
  assert.equal(scoreDay(goals, [...full, log('gaming', 61)]).points, 70);
});
test('multiple entries sum and zero targets award their weight only on nonempty days', () => {
  assert.equal(scoreDay(goals, [log('study', 30), log('study', 30)]).points, 18);
  assert.equal(scoreDay([activity('zero', 0, 20)], [log('zero', 1)]).points, 40);
});
test('archived goals do not score', () => {
  assert.equal(
    scoreDay(
      goals.map((g) => ({ ...g, is_active: false })),
      [log('study', 60)],
    ).points,
    0,
  );
});
test('streak stops at missing or partial days and includes a perfect today', () => {
  const rows = [
    summary('2026-12-05', 'won'),
    summary('2026-12-04', 'won'),
    summary('2026-12-02', 'won'),
  ];
  assert.equal(streak(rows, '2026-12-06'), 2);
  rows.push({ ...summary('2026-12-06', 'open'), goals_met: 4 });
  assert.equal(streak(rows, '2026-12-06'), 3);
  assert.equal(bestStreak(rows), 3);
});
test('scheduled holidays preserve a streak without adding a win', () => {
  const rows = [
    summary('2026-12-03', 'won'),
    summary('2026-12-04', 'holiday', 0),
    summary('2026-12-05', 'won'),
  ];
  assert.equal(streak(rows, '2026-12-06'), 2);
  assert.equal(bestStreak(rows), 2);
});
test('Monday weeks work across month and year boundaries', () => {
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
  assert.equal(
    weeklyPoints(
      [summary('2026-12-28', 'won'), summary('2027-01-03', 'won'), summary('2027-01-04', 'won')],
      '2026-12-28',
    ),
    200,
  );
});
test('day closer is oldest-first, excludes today, and caps null history to 7 days', () => {
  assert.deepEqual(datesToClose('2026-12-03', '2026-12-06'), ['2026-12-04', '2026-12-05']);
  assert.equal(datesToClose(null, '2026-12-06').length, 7);
  assert.deepEqual(datesToClose('2026-12-05', '2026-12-06'), []);
  assert.equal(shiftDate('2027-01-01', -1), '2026-12-31');
});
