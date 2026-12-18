import { useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import { messageOf } from '../lib/validation';
import { toast } from '../components/Toast';
import { reportUnexpectedError } from '../lib/diagnostics';
export function useAction() {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      if (success) toast(success);
      return true;
    } catch (e) {
      const module = (pathname.split('/').filter(Boolean)[0] ?? 'home').replace(/[^a-z0-9_]/g, '_');
      reportUnexpectedError(module, 'mutation', e);
      const message = messageOf(e);
      setError(message);
      toast(message, 'error');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { run, busy, error, clearError: () => setError(null) };
}
