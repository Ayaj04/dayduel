import { router, type Href } from 'expo-router';

// Deep links and app reloads can open a modal without a navigation history.
export function backOrReplace(fallback: Href = '/(tabs)/today') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
