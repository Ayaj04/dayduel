param(
  [string]$KeystorePath = $env:DAYDUEL_UPLOAD_STORE_FILE,
  [string]$KeyAlias = 'dayduel',
  [string]$DiagnosticTask,
  [switch]$BuildAfterDiagnostic,
  [switch]$VerifyOnly,
  [switch]$NonInteractive
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Initialize-DayDuelBuild.ps1')

function Fail([string]$message) { throw $message }
function Require-File([string]$path, [string]$description) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { Fail "$description is missing: $path" }
}
function PublicEnvValue([string]$name) {
  $inherited = [Environment]::GetEnvironmentVariable($name)
  if ($inherited) { return $inherited }
  foreach ($file in @('.env.production.local', '.env.local', '.env.production', '.env')) {
    $path = Join-Path $projectRoot $file
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
    $line = Get-Content -LiteralPath $path | Where-Object { $_ -match "^\s*$([regex]::Escape($name))\s*=" } | Select-Object -Last 1
    if ($line) { return ($line -replace '^\s*[^=]+=\s*', '').Trim(' ', '"', "'") }
  }
  return $null
}
function Read-Secret([string]$prompt) {
  if ($NonInteractive) { Fail "$prompt is required. Set the DAYDUEL_UPLOAD_* environment variables or run interactively." }
  $secure = Read-Host $prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secure.Dispose() }
}
function Invoke-DayDuelGradleTask([string]$taskName, [switch]$Stacktrace) {
  Push-Location $androidRoot
  try {
    $gradleArguments = @($taskName, '--no-daemon', '--max-workers=4', '--no-parallel', '--console=plain')
    if ($Stacktrace) { $gradleArguments += '--stacktrace' }
    & .\gradlew.bat @gradleArguments
    if ($LASTEXITCODE -ne 0) { Fail "Gradle task failed: $taskName" }
  } finally { Pop-Location }
}
if ($VerifyOnly -and ($DiagnosticTask -or $BuildAfterDiagnostic)) { Fail '-VerifyOnly cannot be combined with a Gradle task.' }
if (-not $VerifyOnly) {
  Require-File (Join-Path $androidRoot 'gradlew.bat') 'Gradle wrapper'
  Require-File (Join-Path $projectRoot 'package-lock.json') 'npm lockfile'
  $gradleFile = Join-Path $androidRoot 'app\build.gradle'
  Require-File $gradleFile 'Android app Gradle configuration'
  $gradleText = Get-Content -LiteralPath $gradleFile -Raw
  if ($gradleText -notmatch 'signingConfig\s+signingConfigs\.release' -or $gradleText -notmatch 'debuggable\s+false') {
    Fail 'Release signing or non-debuggable configuration is missing from android/app/build.gradle. Check whether Expo Prebuild regenerated it.'
  }
}

if ($DiagnosticTask) {
  if ($DiagnosticTask -notmatch '^(:[A-Za-z0-9_.\[\]-]+){2,}$') { Fail 'Pass one fully qualified Gradle task, such as :module:extractReleaseAnnotations.' }
  if ($DiagnosticTask -match '(?i)(^|:)clean($|:)') { Fail 'The diagnostic mode does not run clean tasks.' }
}
if ($BuildAfterDiagnostic -and -not $DiagnosticTask) { Fail '-BuildAfterDiagnostic requires -DiagnosticTask.' }
$requiresSigning = (-not $VerifyOnly) -and ((-not $DiagnosticTask) -or ($DiagnosticTask -match '(?i)release') -or $BuildAfterDiagnostic)

if (-not $VerifyOnly -and (-not $DiagnosticTask -or $BuildAfterDiagnostic)) {
  $url = PublicEnvValue 'EXPO_PUBLIC_SUPABASE_URL'
  $publishable = PublicEnvValue 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
  $anon = PublicEnvValue 'EXPO_PUBLIC_SUPABASE_ANON_KEY'
  $clientKey = if ($publishable) { $publishable } else { $anon }
  if ($url -notmatch '^https://[^/]+$' -or -not $clientKey -or $clientKey.Length -lt 20) {
    Fail 'Production Supabase URL or client key is missing from the Expo environment files.'
  }
  if ($clientKey.StartsWith('sb_secret_')) { Fail 'A Supabase secret key cannot be embedded in the APK.' }
  if ($clientKey.StartsWith('eyJ')) {
    try {
      $part = $clientKey.Split('.')[1].Replace('-', '+').Replace('_', '/')
      $part = $part.PadRight($part.Length + ((4 - $part.Length % 4) % 4), '=')
      $payload = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($part)) | ConvertFrom-Json
      if ($payload.role -ne 'anon') { Fail 'The Expo public key is not an anon-role client key.' }
    } catch {
      if ($_.Exception.Message -like '*not an anon-role*') { throw }
      Fail 'The legacy Supabase anon key could not be validated.'
    }
  }
}

$storePassword = $null
$keyPassword = $null
if ($requiresSigning -or $VerifyOnly) {
  if (-not $KeystorePath) { Fail 'Pass -KeystorePath with your existing release keystore outside the project.' }
  $KeystorePath = (Resolve-Path -LiteralPath $KeystorePath).Path
  Require-File $KeystorePath 'Release keystore'
  if ($KeystorePath.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    Fail 'Keep the release keystore outside the DayDuel project directory.'
  }
  if (-not $KeyAlias) { Fail 'Release key alias is required.' }
  if ($requiresSigning) {
    $storePassword = [Environment]::GetEnvironmentVariable('DAYDUEL_UPLOAD_STORE_PASSWORD')
    $keyPassword = [Environment]::GetEnvironmentVariable('DAYDUEL_UPLOAD_KEY_PASSWORD')
    if (-not $storePassword) { $storePassword = Read-Secret 'Release keystore password' }
    if (-not $keyPassword) { $keyPassword = Read-Secret 'Release key password' }
    if (-not $storePassword -or -not $keyPassword) { Fail 'Signing passwords cannot be empty.' }
    $env:DAYDUEL_UPLOAD_STORE_FILE = $KeystorePath
    $env:DAYDUEL_UPLOAD_KEY_ALIAS = $KeyAlias
    $env:DAYDUEL_UPLOAD_STORE_PASSWORD = $storePassword
    $env:DAYDUEL_UPLOAD_KEY_PASSWORD = $keyPassword
  }
}
try {
  if ($DiagnosticTask -and -not $VerifyOnly) {
    Invoke-DayDuelGradleTask $DiagnosticTask -Stacktrace
    Write-Output "Diagnostic Gradle task passed: $DiagnosticTask"
  }

  if (-not $VerifyOnly -and (-not $DiagnosticTask -or $BuildAfterDiagnostic)) {
    Push-Location $projectRoot
    try {
      & npm.cmd run check
      if ($LASTEXITCODE -ne 0) { Fail 'TypeScript or tests failed; release build stopped.' }
    } finally { Pop-Location }
    Invoke-DayDuelGradleTask ':app:assembleRelease'
  }
} finally {
  Remove-Item Env:DAYDUEL_UPLOAD_STORE_FILE, Env:DAYDUEL_UPLOAD_KEY_ALIAS, Env:DAYDUEL_UPLOAD_STORE_PASSWORD, Env:DAYDUEL_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
  $storePassword = $null
  $keyPassword = $null
}

if ($DiagnosticTask -and -not $BuildAfterDiagnostic) { return }

$apk = Join-Path $androidRoot 'app\build\outputs\apk\release\app-release.apk'
Require-File $apk 'Release APK'
if ((Get-Item -LiteralPath $apk).Length -le 0) { Fail 'Release APK is empty.' }
$apksigner = Join-Path $sdkHome 'build-tools\37.0.0\apksigner.bat'
$signature = & $apksigner verify --verbose --print-certs $apk 2>&1
if ($LASTEXITCODE -ne 0) { Fail 'APK signature verification failed.' }
$signatureText = $signature -join "`n"
if ($signatureText -match 'Android Debug') { Fail 'Release APK is signed with an Android debug certificate.' }
if ($signatureText -notmatch '(?im)^Number of signers:[ \t]*1[ \t]*$') { Fail 'Expected exactly one APK signer.' }
$certificateLine = [regex]::Match($signatureText, '(?im)^[^\r\n]*\bcertificate[ \t]+SHA[ -]?256[ \t]+(?:digest|fingerprint)[ \t]*:[ \t]*([0-9a-fA-F: \t]+)$')
$certificate = ($certificateLine.Groups[1].Value -replace '[^0-9a-fA-F]', '').ToUpperInvariant()
if ($certificate.Length -ne 64) { Fail 'Could not read the APK signing certificate SHA-256 fingerprint.' }
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
Require-File $keytool 'JDK keytool'
$previousErrorActionPreference = $ErrorActionPreference
try {
  $ErrorActionPreference = 'Continue'
  $keystoreListing = '' | & $keytool -list -v -keystore $KeystorePath -alias $KeyAlias 2>&1
} finally { $ErrorActionPreference = $previousErrorActionPreference }
if ($LASTEXITCODE -ne 0) { Fail 'Could not read the release keystore certificate for comparison.' }
$keystoreText = $keystoreListing -join "`n"
$keystoreLine = [regex]::Match($keystoreText, '(?im)^[ \t]*SHA256:[ \t]*([0-9a-fA-F: \t]+)$')
$keystoreCertificate = ($keystoreLine.Groups[1].Value -replace '[^0-9a-fA-F]', '').ToUpperInvariant()
if ($keystoreCertificate.Length -ne 64) { Fail 'Could not read the release keystore certificate SHA-256 fingerprint.' }
if ($certificate -ne $keystoreCertificate) { Fail 'APK signing certificate does not match the existing release keystore.' }
$aapt = Join-Path $sdkHome 'build-tools\37.0.0\aapt.exe'
$badging = & $aapt dump badging $apk 2>&1
if ($LASTEXITCODE -ne 0) { Fail 'Could not inspect APK metadata.' }
$package = [regex]::Match(($badging -join "`n"), "package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'")
if (-not $package.Success) { Fail 'Could not read APK package ID and version.' }
if ($package.Groups[1].Value -ne 'com.dayduel.app') { Fail 'APK package ID does not match DayDuel.' }
$badgingText = $badging -join "`n"
if ($badgingText -match '(?m)^application-debuggable') { Fail 'Release APK is debuggable.' }
$minSdk = [regex]::Match($badgingText, "(?m)^sdkVersion:'(\d+)'").Groups[1].Value
$targetSdk = [regex]::Match($badgingText, "(?m)^targetSdkVersion:'(\d+)'").Groups[1].Value
if ($minSdk -ne '24' -or $targetSdk -ne '36') { Fail 'APK minimum or target Android SDK does not match the native project.' }
$nativeCode = [regex]::Match($badgingText, "(?m)^native-code:\s*(.*)$").Groups[1].Value
if ($nativeCode -notmatch 'arm64-v8a' -or $nativeCode -notmatch 'armeabi-v7a') {
  Fail 'Release APK is missing required ARM native libraries.'
}
$apkFiles = & $aapt list $apk 2>&1
if ($LASTEXITCODE -ne 0 -or -not ($apkFiles -match '^assets/index\.android\.bundle$')) {
  Fail 'Release APK does not contain the bundled production JavaScript.'
}
$releaseRoot = Join-Path $projectRoot 'release'
New-Item -ItemType Directory -Force -Path $releaseRoot | Out-Null
$certificateFile = Join-Path $releaseRoot 'release-cert.sha256'
if (Test-Path -LiteralPath $certificateFile) {
  if ((Get-Content -LiteralPath $certificateFile -Raw).Trim() -ne $certificate) {
    Fail 'Signing certificate changed. Reuse the original key to preserve update compatibility.'
  }
}
$versionCodeFile = Join-Path $releaseRoot 'last-version-code.txt'
$currentCode = [int]$package.Groups[2].Value
if (Test-Path -LiteralPath $versionCodeFile) {
  $previousCode = [int](Get-Content -LiteralPath $versionCodeFile -Raw).Trim()
  if ($currentCode -lt $previousCode) { Fail 'Android version code is lower than the previous release.' }
  if ($currentCode -eq $previousCode -and -not (Test-Path -LiteralPath (Join-Path $releaseRoot "DayDuel-v$($package.Groups[3].Value).apk"))) {
    Fail 'A new release must use a higher Android version code.'
  }
}
$destination = Join-Path $releaseRoot "DayDuel-v$($package.Groups[3].Value).apk"
if (Test-Path -LiteralPath $destination) {
  $oldHash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash
  $newHash = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash
  if ($oldHash -ne $newHash) { Fail 'This version already has a different release APK. Increment version name and version code before rebuilding.' }
} else { Copy-Item -LiteralPath $apk -Destination $destination }
if (-not (Test-Path -LiteralPath $certificateFile)) {
  Set-Content -LiteralPath $certificateFile -Value $certificate -Encoding ascii
}
$currentCode | Set-Content -LiteralPath $versionCodeFile -Encoding ascii
$hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash
Set-Content -LiteralPath (Join-Path $releaseRoot 'SHA256SUMS.txt') -Value "$hash *$(Split-Path -Leaf $destination)" -Encoding ascii
Write-Output "Release APK: $destination"
Write-Output "Package: $($package.Groups[1].Value), version: $($package.Groups[3].Value), code: $($package.Groups[2].Value)"
Write-Output "Signing certificate SHA-256: $certificate"
Write-Output "APK SHA-256: $hash"
Write-Output "Native architectures: $nativeCode"
Write-Output "Android SDK: minimum $minSdk, target $targetSdk"
