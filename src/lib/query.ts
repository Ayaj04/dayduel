import { QueryCache, QueryClient } from '@tanstack/react-query';
import { reportUnexpectedError } from './diagnostics';
import { retryTransient } from './retryPolicy';
export const freshness = {
  live: 60_000,
  week: 120_000,
  history: 30 * 60_000,
  catalog: 15 * 60_000,
  profile: 30 * 60_000,
} as const;

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      const operation = String(query.queryKey[0] ?? 'unknown').replace(/[^a-z0-9_]/g, '_');
      reportUnexpectedError('query', operation, error);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: freshness.live,
      gcTime: 24 * 60 * 60_000,
      retry: retryTransient,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
      refetchOnReconnect: true,
    },
    mutations: { retry: false, networkMode: 'always' },
  },
});
export const keys = {
  profile: (id: string) => ['profile', id] as const,
  activities: (id: string) => ['activities', id] as const,
  logs: (id: string, date: string) => ['logs', id, date] as const,
  summaries: (id: string) => ['summaries', id] as const,
  historyView: (id: string) => ['history-view', id] as const,
  penalties: (id: string) => ['penalties', id] as const,
  dareReasons: (id: string, dates: string[]) => ['dare-reasons', id, ...dates] as const,
  partnership: (id: string) => ['partnership', id] as const,
  cards: (id: string) => ['cards', id] as const,
  holidays: (id: string) => ['holidays', id] as const,
  partner: (id: string) => ['partner', id] as const,
  partnerDetails: (id: string) => ['partner-details', id] as const,
  rules: () => ['dayduel-rules'] as const,
  rewards: (id: string) => ['rewards', id] as const,
  windows: (id: string) => ['windows', id] as const,
  tokens: (id: string) => ['tokens', id] as const,
  proposals: (id: string) => ['proposals', id] as const,
};
export async function invalidateOwn(id: string) {
  await Promise.all(
    [
      'activities',
      'logs',
      'summaries',
      'history-view',
      'penalties',
      'profile',
      'rewards',
      'windows',
      'tokens',
      'proposals',
    ].map((key) => queryClient.invalidateQueries({ queryKey: [key, id] })),
  );
}
