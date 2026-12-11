import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import type { AuthLinkPath } from './authLinks';

export function authRedirectUrl(path: AuthLinkPath) {
  return Platform.OS === 'web' ? `${window.location.origin}/${path}` : Linking.createURL(path);
}
