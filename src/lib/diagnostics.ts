import Constants from 'expo-constants';
import { supabase } from './supabase';

const lastSent = new Map<string, number>();
let sentThisSession = 0;

export function diagnosticCode(error: unknown): string | null {
  const value = error as { status?: number; code?: string; name?: string } | null;
  if (value?.name === 'AbortError') return null;
  if (
    value?.status &&
    value.status >= 400 &&
    value.status < 500 &&
    value.status !== 408 &&
    value.status !== 429
  )
    return null;
  if (value?.code && /^[A-Za-z0-9_-]{1,40}$/.test(value.code)) return value.code;
  return 'network_error';
}

export function reportUnexpectedError(module: string, operation: string, error: unknown) {
  const errorCode = diagnosticCode(error);
  if (!errorCode || !/^[a-z0-9_]{1,40}$/.test(module) || !/^[a-z0-9_]{1,40}$/.test(operation))
    return;
  const key = module + ':' + operation + ':' + errorCode;
  const now = Date.now();
  if (sentThisSession >= 5 || now - (lastSent.get(key) ?? 0) < 15 * 60_000) return;
  sentThisSession++;
  lastSent.set(key, now);
  const version = Constants.expoConfig?.version ?? 'unknown';
  // A failed operation is already rolled back; this separate, best-effort RPC
  // cannot make the original action fail again or recurse into diagnostics.
  void Promise.resolve(
    supabase.rpc('report_diagnostic', {
      p_module: module,
      p_operation: operation,
      p_error_code: errorCode,
      p_severity: 'error',
      p_app_version: version,
    }),
  ).catch(() => {});
}
