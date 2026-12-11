import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
const key = (name: string, userId: string) => `partner_pin_${name}_${userId}`;
export const pinSupported = Platform.OS !== 'web';
export const recoveryQuestions = [
  'What was the name of your first school?',
  'What is the name of your childhood best friend?',
  'What was the name of your first pet?',
] as const;
const normalizeAnswer = (answer: string) => answer.trim().toLocaleLowerCase();
export async function recoveryQuestion(userId: string) {
  const stored = await SecureStore.getItemAsync(key('question', userId));
  return stored && recoveryQuestions.includes(stored as (typeof recoveryQuestions)[number])
    ? stored
    : null;
}
export async function verifyRecoveryAnswer(userId: string, answer: string) {
  const attemptState = JSON.parse(
    (await SecureStore.getItemAsync(key('recovery_attempts', userId))) ?? '{"count":0,"until":0}',
  ) as { count: number; until: number };
  if (attemptState.until > Date.now())
    throw new Error(`Try again in ${Math.ceil((attemptState.until - Date.now()) / 1000)} seconds.`);
  const [salt, expected] = await Promise.all([
    SecureStore.getItemAsync(key('answer_salt', userId)),
    SecureStore.getItemAsync(key('answer_hash', userId)),
  ]);
  if (!salt || !expected) throw new Error('Set a recovery question with your current PIN first.');
  const actual = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${normalizeAnswer(answer)}:${salt}`,
  );
  if (actual === expected) {
    await SecureStore.deleteItemAsync(key('recovery_attempts', userId));
    return true;
  }
  const count = attemptState.until ? 1 : attemptState.count + 1;
  await SecureStore.setItemAsync(
    key('recovery_attempts', userId),
    JSON.stringify({ count: count >= 5 ? 0 : count, until: count >= 5 ? Date.now() + 30_000 : 0 }),
  );
  if (count >= 5) throw new Error('Too many wrong answers. Try again in 30 seconds.');
  return false;
}
export async function saveRecoveryQuestion(userId: string, question: string, answer: string) {
  if (!recoveryQuestions.includes(question as (typeof recoveryQuestions)[number]))
    throw new Error('Choose a listed question.');
  if (normalizeAnswer(answer).length < 3)
    throw new Error('Use an answer of at least 3 characters.');
  const salt = Array.from(await Crypto.getRandomBytesAsync(16), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${normalizeAnswer(answer)}:${salt}`,
  );
  await SecureStore.setItemAsync(key('answer_salt', userId), salt);
  await SecureStore.setItemAsync(key('answer_hash', userId), hash);
  // Activate the question only after its answer is safely stored.
  await SecureStore.setItemAsync(key('question', userId), question);
}
export async function pinSettings(userId: string) {
  if (!pinSupported) return { configured: false, biometric: false };
  return {
    configured: !!(await SecureStore.getItemAsync(key('hash', userId))),
    biometric: (await SecureStore.getItemAsync(key('biometric', userId))) === 'true',
  };
}
export async function savePin(userId: string, pin: string, biometric: boolean) {
  if (!pinSupported) throw new Error('Partner PIN is available in the Android app.');
  if (!/^\d{4}$/.test(pin)) throw new Error('Choose exactly 4 digits.');
  const salt = Array.from(await Crypto.getRandomBytesAsync(16), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin + salt);
  // The hash is written last so a partial write can never enable an incomplete PIN.
  await SecureStore.setItemAsync(key('salt', userId), salt);
  await SecureStore.setItemAsync(key('biometric', userId), String(biometric));
  await SecureStore.setItemAsync(key('hash', userId), hash);
  await SecureStore.deleteItemAsync(key('attempts', userId));
}
export async function verifyPin(userId: string, pin: string): Promise<boolean> {
  if (!pinSupported) throw new Error('Use the Android app to unlock partner view.');
  const state = JSON.parse(
    (await SecureStore.getItemAsync(key('attempts', userId))) ?? '{"count":0,"until":0}',
  ) as { count: number; until: number };
  if (state.until > Date.now())
    throw new Error(`Try again in ${Math.ceil((state.until - Date.now()) / 1000)} seconds.`);
  const [salt, expected] = await Promise.all([
    SecureStore.getItemAsync(key('salt', userId)),
    SecureStore.getItemAsync(key('hash', userId)),
  ]);
  if (!salt || !expected) throw new Error('Set up your Partner View PIN first.');
  const actual = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin + salt);
  if (actual === expected) {
    await SecureStore.deleteItemAsync(key('attempts', userId));
    return true;
  }
  const count = state.until ? 1 : state.count + 1;
  await SecureStore.setItemAsync(
    key('attempts', userId),
    JSON.stringify({ count: count >= 5 ? 0 : count, until: count >= 5 ? Date.now() + 30_000 : 0 }),
  );
  if (count >= 5) throw new Error('Too many attempts. Try again in 30 seconds.');
  return false;
}
export async function removePin(userId: string) {
  await SecureStore.deleteItemAsync(key('hash', userId));
  await Promise.all(
    [
      'salt',
      'biometric',
      'attempts',
      'question',
      'answer_salt',
      'answer_hash',
      'recovery_attempts',
    ].map((name) => SecureStore.deleteItemAsync(key(name, userId))),
  );
}
export async function biometricAvailable() {
  return (
    pinSupported &&
    (await LocalAuthentication.hasHardwareAsync()) &&
    (await LocalAuthentication.isEnrolledAsync())
  );
}
export async function authenticateBiometric() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock partner view',
    disableDeviceFallback: true,
    cancelLabel: 'Use PIN',
  });
  return result.success;
}
