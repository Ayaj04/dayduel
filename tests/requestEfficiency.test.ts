import test from 'node:test';
import assert from 'node:assert/strict';
import { measuredFetch, requestBucket, requestMetrics, resetRequestMetrics } from '../src/lib/requestMetrics.ts';
import { retryTransient } from '../src/lib/retryPolicy.ts';

test('request counters group endpoints without recording URLs or values', async () => {
  resetRequestMetrics();
  const wrapped = measuredFetch(async () => new Response(null, { status: 204 }), true);
  await wrapped('https://example.supabase.co/rest/v1/rpc/recompute_day?secret=not-recorded');
  await wrapped('https://example.supabase.co/rest/v1/daily_summaries?user_id=private');
  assert.equal(requestMetrics().rpc.attempts, 1);
  assert.equal(requestMetrics().rest.succeeded, 1);
  assert.equal(JSON.stringify(requestMetrics()).includes('secret'), false);
  assert.equal(requestBucket('https://example.supabase.co/auth/v1/token'), 'auth');
  resetRequestMetrics();
});

test('bounded retries exclude permanent auth and validation errors', () => {
  assert.equal(retryTransient(0, { status: 503 }), true);
  assert.equal(retryTransient(1, { status: 429 }), false);
  assert.equal(retryTransient(2, { status: 503 }), false);
  assert.equal(retryTransient(0, { status: 401 }), false);
  assert.equal(retryTransient(0, { code: 'PGRST116' }), false);
  assert.equal(retryTransient(0, { code: '23505' }), false);
});
