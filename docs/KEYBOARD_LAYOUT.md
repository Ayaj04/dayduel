# Android keyboard layout update

The app uses edge-to-edge Android rendering. MainActivity already declares
`android:windowSoftInputMode="adjustResize"`, and React Native's native Modal
window also requests `adjustResize`. Those flags alone did not keep the shared
screen and sheet content visible: the screen's Android `KeyboardAvoidingView`
had no behavior, and the sheet had no keyboard avoidance or focused-field
scrolling. The sheet's 85% maximum height also left a long form needing an
explicitly shrinkable scroll area.

The shared `Screen` and `Sheet` now use one `KeyboardAvoidingView` each with
`padding` behavior. The native Modal keeps its own keyboard handler because it
has a separate window. The sheet accounts for the status bar in that window,
keeps its bottom safe area, and lets the form scroll below an accessible
header and close button. The shared `Field` tells the nearest scroll container
which input has focus; after the keyboard or layout changes, the container
measures the actual visible viewport and scrolls only if the field is outside
it. A long multiline input is capped in height and scrolls internally.
Listeners are installed only while a field has focus and removed on blur or
unmount. The bottom tab bar hides while typing and returns on keyboard close.

The Android app config explicitly requests `resize`; the existing native
manifest already contains `adjustResize`, so no prebuild or Gradle cache reset
is needed. Expo config, native Gradle metadata and package metadata all use
version 1.0.2, Android code 3. The package ID and signing configuration are
unchanged.

## Validation

- `npm run check`: TypeScript and 47 tests passed, including focused-input
  scroll geometry cases.
- `npm run export:android`: Android JavaScript bundle exported.
- Physical keyboard behavior is **not yet verified**: no ADB device was
  connected during this change. Geometry tests do not simulate a real IME or
  a native Modal window.
- The repository has no lint script. The Android release APK has not been
  rebuilt or installed.

## Physical Android checklist before distribution

On the installed 1.0.2 build, open Today > Healthy Meals > Log. Switch between
the numeric value field and meal name, type a long name, scroll to Save, use
Android Back to dismiss the keyboard, and confirm the sheet returns to its
resting position without losing text. Repeat with Study and Exercise logging,
then with a multiline dare description, sign-in/sign-up, goal editing, Profile,
and the six-digit Partner Space PIN. Check a small phone, large font, gesture
navigation and three-button navigation. Try Gboard and Samsung Keyboard where
available. Confirm Save/Submit works while the keyboard is open and the tab bar
returns afterward.

Build with the existing keystore after testing:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\dayduel\scripts\build-android-release.ps1 -KeystorePath 'D:\AppKeys\dayduel-release.jks' -KeyAlias dayduel
```

Enter signing passwords only at the local secure PowerShell prompts. Install
the verified `D:\dayduel\release\DayDuel-v1.0.2.apk` over the existing app;
do not uninstall it.
