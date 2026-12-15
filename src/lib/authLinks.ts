export type AuthLinkPath = 'auth/callback' | 'reset-password';
export type AuthLinkCredentials =
  { code: string } | { access_token: string; refresh_token: string };

// The installed Android app owns this scheme in AndroidManifest.xml. Keep the
// production redirect independent of a development server or Expo Go URL.
export function nativeAuthRedirectUrl(path: AuthLinkPath): string {
  return `dayduel://${path}`;
}

// Parse only the route that is currently handling the link. Never log this URL:
// both implicit-flow tokens and PKCE codes are credentials.
export function parseAuthLink(url: string, path: AuthLinkPath): AuthLinkCredentials | null {
  const link = new URL(url);
  const route = link.protocol === 'dayduel:' ? `${link.host}${link.pathname}` : link.pathname;
  if (route.replace(/^\/(?:--\/)?/, '').replace(/\/$/, '') !== path) return null;
  const fragment = new URLSearchParams(link.hash.slice(1));
  const param = (key: string) => fragment.get(key) ?? link.searchParams.get(key);
  if (param('error') || param('error_description'))
    throw new Error(param('error_description') ?? 'This email link is invalid or has expired.');
  const type = param('type');
  if (type && type !== (path === 'reset-password' ? 'recovery' : 'signup'))
    throw new Error('Open the correct confirmation or password reset link from your email.');
  const code = param('code');
  if (code) return { code };
  const access_token = param('access_token'),
    refresh_token = param('refresh_token');
  if (access_token && refresh_token) {
    if (path === 'reset-password' && type !== 'recovery')
      throw new Error('Open the password reset link from your email.');
    return { access_token, refresh_token };
  }
  throw new Error('Open the link from your email, or request a new one.');
}
