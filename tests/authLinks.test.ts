import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeAuthRedirectUrl, parseAuthLink } from '../src/lib/authLinks.ts';

test('installed Android links use the registered scheme and exact Supabase redirects', () => {
  assert.equal(nativeAuthRedirectUrl('reset-password'), 'dayduel://reset-password');
  assert.equal(nativeAuthRedirectUrl('auth/callback'), 'dayduel://auth/callback');
});

test('email confirmation accepts web and installed-app callback links', () => {
  for (const base of ['https://dayduel.example/auth/callback', 'dayduel://auth/callback']) {
    assert.deepEqual(
      parseAuthLink(
        `${base}#access_token=access&refresh_token=refresh&type=signup`,
        'auth/callback',
      ),
      {
        access_token: 'access',
        refresh_token: 'refresh',
      },
    );
  }
});

test('password recovery accepts implicit and PKCE links, including Expo development URLs', () => {
  assert.deepEqual(
    parseAuthLink(
      'dayduel://reset-password#access_token=a&refresh_token=b&type=recovery',
      'reset-password',
    ),
    {
      access_token: 'a',
      refresh_token: 'b',
    },
  );
  assert.deepEqual(
    parseAuthLink('exp://192.168.1.2:8081/--/reset-password?code=once', 'reset-password'),
    { code: 'once' },
  );
  assert.deepEqual(
    parseAuthLink('http://localhost:8081/reset-password?code=once', 'reset-password'),
    { code: 'once' },
  );
});

test('unrelated deep links are ignored and the wrong link type cannot open password editing', () => {
  assert.equal(parseAuthLink('dayduel://today', 'reset-password'), null);
  assert.equal(parseAuthLink('dayduel://auth/callback?code=once', 'reset-password'), null);
  assert.throws(
    () =>
      parseAuthLink(
        'dayduel://reset-password#access_token=a&refresh_token=b&type=signup',
        'reset-password',
      ),
    /correct confirmation or password reset link/,
  );
});

test('expired links report errors from the query or fragment before attempting an exchange', () => {
  for (const delimiter of ['?', '#']) {
    assert.throws(
      () =>
        parseAuthLink(
          `https://dayduel.example/reset-password${delimiter}error=access_denied&error_description=Link+expired&code=stale`,
          'reset-password',
        ),
      /Link expired/,
    );
  }
});

test('missing or incomplete credentials fail without treating an existing session as recovery', () => {
  for (const suffix of ['', '#access_token=a', '#refresh_token=b', '?code=']) {
    assert.throws(
      () => parseAuthLink(`https://dayduel.example/reset-password${suffix}`, 'reset-password'),
      /Open the link from your email/,
    );
  }
});

test('implicit sessions without recovery type cannot authorize a password reset', () => {
  for (const suffix of [
    '#access_token=a&refresh_token=b',
    '#access_token=a&refresh_token=b&type=signup',
  ]) {
    assert.throws(
      () => parseAuthLink(`dayduel://reset-password${suffix}`, 'reset-password'),
      /password reset link|correct confirmation or password reset link/,
    );
  }
});
