import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarDaysRemaining,
  filteredPartnerDares,
  partnerDareCounts,
  partnerDareStatus,
  partnerLocalDate,
} from '../src/lib/partnerDares.ts';
import type { Penalty } from '../src/types/db.ts';

const make = (id: string, status: Penalty['status'], due: string): Penalty => ({
  id,
  user_id: 'recipient',
  card_id: null,
  title: id,
  description: null,
  source_date: '2026-12-16',
  due_date: due,
  status,
  completed_at: null,
  created_at: `2026-12-17T00:00:0${id.length}Z`,
  assigned_by: null,
  assignment_source: 'automatic',
});

test('partner status uses the recipient calendar day and recorded completion', () => {
  const instant = new Date('2026-12-17T20:00:00Z');
  assert.equal(partnerLocalDate(instant, 'Asia/Kolkata'), '2026-12-18');
  assert.equal(partnerLocalDate(instant, 'America/New_York'), '2026-12-17');
  assert.equal(partnerDareStatus(make('old', 'pending', '2026-12-17'), '2026-12-18'), 'expired');
  assert.equal(partnerDareStatus(make('old', 'done', '2026-12-17'), '2026-12-18'), 'done');
  assert.equal(calendarDaysRemaining('2026-12-20', '2026-12-18'), 2);
});

test('partner dare counts include only assigned records and nearest deadline sorts first', () => {
  const dares = [
    make('late', 'pending', '2026-12-20'),
    make('done', 'done', '2026-12-16'),
    make('expired', 'pending', '2026-12-17'),
    make('soon', 'pending', '2026-12-18'),
  ];
  assert.deepEqual(partnerDareCounts(dares, '2026-12-18'), {
    all: 4,
    pending: 2,
    done: 1,
    expired: 1,
  });
  assert.deepEqual(
    filteredPartnerDares(dares, 'pending', '2026-12-18').map((dare) => dare.id),
    ['soon', 'late'],
  );
  assert.deepEqual(
    filteredPartnerDares(dares, 'all', '2026-12-18').map((dare) => dare.id),
    ['soon', 'late', 'expired', 'done'],
  );
});
