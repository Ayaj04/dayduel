import { QueryClient } from '@tanstack/react-query';
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: 1 },
    mutations: { retry: false, networkMode: 'always' },
  },
});
export const keys = {
  profile: (id: string) => ['profile', id] as const,
  activities: (id: string) => ['activities', id] as const,
  logs: (id: string, date: string) => ['logs', id, date] as const,
  summaries: (id: string) => ['summaries', id] as const,
  penalties: (id: string) => ['penalties', id] as const,
  partnership: (id: string) => ['partnership', id] as const,
  cards: (id: string) => ['cards', id] as const,
  hiddenCards: (id: string) => ['hidden-cards', id] as const,
  holidays: (id: string) => ['holidays', id] as const,
  partner: (id: string) => ['partner', id] as const,
};
export async function invalidateOwn(id: string) {
  await Promise.all(
    ['activities', 'logs', 'summaries', 'penalties', 'profile'].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key, id] }),
    ),
  );
}
