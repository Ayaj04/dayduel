# Production password recovery

DayDuel's standalone Android app requests recovery emails with the exact redirect
`dayduel://reset-password`. The native Android manifest registers the `dayduel`
scheme. The app exchanges a returned code or establishes the returned implicit
session, checks that session with Supabase Auth, and only then enables the new
password form. A successful update signs out the local recovery session and
returns the user to sign in.

## Supabase dashboard setup (manual)

In the **existing** Supabase project, open **Authentication → URL Configuration**:

1. Set **Site URL** to `dayduel://auth/callback`. This is the safe app fallback
   for this Android-only release. It must not point at `localhost`.
2. Add these **Redirect URLs**, each as an exact entry:
   - `dayduel://reset-password`
   - `dayduel://auth/callback`
3. Save. Do not use a wildcard in place of either production redirect.

In **Authentication → Email Templates → Reset Password**, use the Supabase
confirmation URL in the link, for example:

```html
<a href="{{ .ConfirmationURL }}">Reset your DayDuel password</a>
```

Remove any hardcoded `http://localhost:3000`, `{{ .SiteURL }}` or custom link
that drops the requested `redirect_to` parameter from this template. A custom
verification URL must preserve the requested redirect, but the built-in
`{{ .ConfirmationURL }}` is the simplest option. Also review the **Confirm
Signup** template for a hardcoded localhost URL; normal registration uses
`dayduel://auth/callback`.

These dashboard settings need to be applied by the project owner. The app
cannot change them. Links issued before a template or URL change keep their old
destination, so request a fresh email after saving. Never share a complete
recovery URL or email containing its token.

## Physical Android test

Use a dedicated account you own. Install the signed `DayDuel-v1.0.1.apk` over
the existing app, then disconnect the laptop and close Expo Go. From DayDuel's
sign-in screen, request a reset for the test account. Confirm the app reports a
sent email only after the request succeeds. Open the **new** email in Gmail and
tap its reset link once. Android should open DayDuel's **Choose a new password**
screen rather than a browser at localhost.

Check that a missing, expired, or already used link shows an error and offers
**Request a new reset link**. For a valid link, verify that mismatched and
under-eight-character passwords are rejected. Save a new password, go to sign
in, confirm the old password fails and the new password succeeds. Recheck
ordinary sign-in and signup. Repeat with the app already open to exercise the
warm-link path. Do not record or paste tokens, passwords, or full email links.

The app's local tests cover redirect generation, route matching, missing
credentials, and invalid link types. They cannot prove email delivery, the
remote dashboard configuration, or the Gmail-to-Android handoff. Those need
the device test above.
