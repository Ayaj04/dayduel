import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { queryClient } from './query';

const prefix = 'dayduel:personal-cache:v1:';
type Snapshot<T> = { savedAt: number; expiresAt: number; value: T };
const pendingWrites = new Map<string, Promise<void>>();

function writeSnapshot(key: string, value: string) {
  const previous = pendingWrites.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => AsyncStorage.setItem(key, value));
  pendingWrites.set(key, next);
  void next
    .catch(() => {})
    .finally(() => {
      if (pendingWrites.get(key) === next) pendingWrites.delete(key);
    });
}

export function parseSnapshot<T>(raw: string | null, now: number): Snapshot<T> | null {
  if (!raw) return null;
  try {
    const snapshot = JSON.parse(raw) as Snapshot<T>;
    if (!Number.isFinite(snapshot.savedAt) || !Number.isFinite(snapshot.expiresAt)) return null;
    if (snapshot.savedAt > now || snapshot.expiresAt <= now || snapshot.value == null) return null;
    return snapshot;
  } catch {
    return null;
  }
}

export function usePersonalSnapshot<T>(
  userId: string,
  category: 'activities' | 'holidays' | `history:${string}`,
  queryKey: readonly unknown[],
) {
  const identity = userId + ':' + category;
  const [readyFor, setReadyFor] = useState('');
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const key = prefix + identity;
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (!active) return;
        const snapshot = parseSnapshot<T>(raw, Date.now());
        const valid = category.startsWith('history:')
          ? !!snapshot?.value &&
            typeof snapshot.value === 'object' &&
            Array.isArray((snapshot.value as { summaries?: unknown }).summaries)
          : Array.isArray(snapshot?.value);
        if (snapshot && valid && !queryClient.getQueryData(queryKey))
          queryClient.setQueryData(queryKey, snapshot.value, { updatedAt: snapshot.savedAt });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReadyFor(identity);
      });
    return () => {
      active = false;
    };
  }, [identity, userId, queryKey[0], queryKey[1]]);
  useEffect(() => {
    if (readyFor !== identity) return;
    const targetHash = queryClient.getQueryCache().find({ queryKey, exact: true })?.queryHash;
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event?.type !== 'updated') return;
      const query = event.query;
      if (query.queryHash !== targetHash) return;
      const data = query.state.data as T | undefined;
      if (!data || !query.state.dataUpdatedAt) return;
      if (category.startsWith('history:')) {
        const summaries = (data as unknown as { summaries?: unknown }).summaries;
        if (!Array.isArray(summaries) || summaries.length > 120) return;
      } else if (!Array.isArray(data) || data.length > 50) return;
      const snapshot: Snapshot<T> = {
        savedAt: query.state.dataUpdatedAt,
        expiresAt:
          query.state.dataUpdatedAt + (category.startsWith('history:') ? 7 : 1) * 24 * 60 * 60_000,
        value: data,
      };
      const serialized = JSON.stringify(snapshot);
      if (serialized.length <= 256_000) writeSnapshot(prefix + identity, serialized);
    });
    return unsubscribe;
  }, [identity, readyFor, queryKey[0], queryKey[1], queryKey[2]]);
  return readyFor === identity;
}

export async function clearPersonalSnapshots(userId: string) {
  await Promise.all(
    [...pendingWrites.entries()]
      .filter(([key]) => key.startsWith(prefix + userId + ':'))
      .map(([, write]) => write.catch(() => {})),
  );
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
  const owned = keys.filter((key) => key.startsWith(prefix + userId + ':'));
  if (owned.length) await AsyncStorage.multiRemove(owned).catch(() => {});
}
