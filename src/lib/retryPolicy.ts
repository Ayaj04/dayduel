export function retryTransient(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  const value = error as { status?: number; code?: string; message?: string; name?: string } | null;
  if (value?.name === 'AbortError') return false;
  // Supabase does not expose Retry-After through every PostgREST error shape.
  // Let the user retry explicitly instead of guessing a delay for 429.
  if (value?.status === 429) return false;
  if (value?.status && value.status < 500 && value.status !== 408)
    return false;
  if (value?.code && /^(PGRST|22|23|28|42)/.test(value.code)) return false;
  return !/unauthori[sz]ed|forbidden|invalid (?:jwt|token|input)|permission denied/i.test(
    value?.message ?? '',
  );
}
