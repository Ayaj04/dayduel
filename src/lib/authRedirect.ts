import { Platform } from 'react-native';
import { nativeAuthRedirectUrl, type AuthLinkPath } from './authLinks';

export function authRedirectUrl(path: AuthLinkPath) {
  return Platform.OS === 'web' ? `${window.location.origin}/${path}` : nativeAuthRedirectUrl(path);
}
