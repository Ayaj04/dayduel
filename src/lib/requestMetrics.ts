type RequestBucket = 'auth' | 'rpc' | 'rest' | 'storage' | 'other';
type RequestCount = { attempts: number; succeeded: number; failed: number };
const counts: Record<RequestBucket, RequestCount> = {
  auth: { attempts: 0, succeeded: 0, failed: 0 },
  rpc: { attempts: 0, succeeded: 0, failed: 0 },
  rest: { attempts: 0, succeeded: 0, failed: 0 },
  storage: { attempts: 0, succeeded: 0, failed: 0 },
  other: { attempts: 0, succeeded: 0, failed: 0 },
};

export function requestBucket(input: RequestInfo | URL): RequestBucket {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const path = new URL(url).pathname;
  if (path.startsWith('/auth/v1/')) return 'auth';
  if (path.startsWith('/rest/v1/rpc/')) return 'rpc';
  if (path.startsWith('/rest/v1/')) return 'rest';
  if (path.startsWith('/storage/v1/')) return 'storage';
  return 'other';
}

export function requestMetrics() {
  return Object.fromEntries(
    Object.entries(counts).map(([name, count]) => [name, { ...count }]),
  ) as Record<RequestBucket, RequestCount>;
}

export function resetRequestMetrics() {
  for (const count of Object.values(counts)) count.attempts = count.succeeded = count.failed = 0;
}

export function measuredFetch(inner: typeof fetch, enabled: boolean): typeof fetch {
  if (!enabled) return inner;
  return async (input, init) => {
    const count = counts[requestBucket(input)];
    count.attempts++;
    try {
      const response = await inner(input, init);
      if (response.ok) count.succeeded++;
      else count.failed++;
      return response;
    } catch (error) {
      count.failed++;
      throw error;
    }
  };
}
