$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$toolsRoot = Join-Path $projectRoot '.tools'
$androidRoot = Join-Path $projectRoot 'android'
$sdkHome = Join-Path $toolsRoot 'android-sdk'
$gradleHome = Join-Path $toolsRoot 'gradle-home'
$mavenCache = Join-Path $toolsRoot 'maven-cache'

$nodeDir = Get-ChildItem -LiteralPath $toolsRoot -Directory -Filter 'node-*-win-x64' -ErrorAction SilentlyContinue |
  Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'node.exe') -PathType Leaf } |
  Sort-Object Name -Descending | Select-Object -First 1
if (-not $nodeDir) { throw "Project-local Node.js is missing from $toolsRoot." }
$env:Path = "$($nodeDir.FullName);$env:Path"
$nodeVersion = (& (Join-Path $nodeDir.FullName 'node.exe') --version).TrimStart('v')
if ([version]$nodeVersion -lt [version]'22.13.0') { throw "Node.js 22.13+ is required; detected $nodeVersion." }

$javaCandidates = @()
if ($env:JAVA_HOME) { $javaCandidates += $env:JAVA_HOME }
$javaCandidates += (Join-Path $toolsRoot 'jdk-17')
$javaCandidates += @(Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending | Select-Object -ExpandProperty FullName)
$javaHome = $null
foreach ($candidate in $javaCandidates) {
  $javaExe = Join-Path $candidate 'bin\java.exe'
  if (-not (Test-Path -LiteralPath $javaExe -PathType Leaf)) { continue }
  $versionLine = (& $javaExe --version | Select-Object -First 1).ToString()
  if ($versionLine -match '(?:^|\s)17\.') { $javaHome = $candidate; break }
}
if (-not $javaHome) { throw 'Microsoft JDK 17 is missing. Set JAVA_HOME to a JDK 17 installation.' }
$env:JAVA_HOME = $javaHome
$env:Path = "$(Join-Path $javaHome 'bin');$env:Path"

foreach ($required in @(
  (Join-Path $sdkHome 'platforms\android-37.0\android.jar'),
  (Join-Path $sdkHome 'build-tools\37.0.0\apksigner.bat'),
  (Join-Path $sdkHome 'build-tools\37.0.0\aapt.exe'),
  (Join-Path $sdkHome 'platform-tools\adb.exe'),
  (Join-Path $sdkHome 'ndk\27.1.12297006\source.properties'),
  (Join-Path $sdkHome 'cmake\3.31.6\bin\cmake.exe'),
  (Join-Path $sdkHome 'cmake\3.31.6\bin\ninja.exe'),
  (Join-Path $androidRoot 'gradlew.bat')
)) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "Build tool is missing: $required" }
}
if (-not (Test-Path -LiteralPath $gradleHome -PathType Container)) { throw "Gradle home is missing: $gradleHome" }
if (-not (Test-Path -LiteralPath $mavenCache -PathType Container)) { throw "Project Maven cache is missing: $mavenCache" }

$cmakeVersion = (& (Join-Path $sdkHome 'cmake\3.31.6\bin\cmake.exe') --version | Select-Object -First 1).ToString()
$ninjaVersion = (& (Join-Path $sdkHome 'cmake\3.31.6\bin\ninja.exe') --version | Select-Object -First 1).ToString()
if ($cmakeVersion -notmatch '^cmake version 3\.31\.6$') { throw "Expected CMake 3.31.6; detected $cmakeVersion." }
if ([version]$ninjaVersion -lt [version]'1.12.0') { throw "Ninja 1.12+ is required; detected $ninjaVersion." }
$longPathsEnabled = (Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled).LongPathsEnabled
if ($longPathsEnabled -ne 1) { throw 'Windows LongPathsEnabled must be 1. Enable it and restart.' }

$env:ANDROID_HOME = $sdkHome
$env:ANDROID_SDK_ROOT = $sdkHome
$env:GRADLE_USER_HOME = $gradleHome
$env:DAYDUEL_MAVEN_CACHE = $mavenCache
$env:Path = "$(Join-Path $sdkHome 'platform-tools');$(Join-Path $sdkHome 'cmake\3.31.6\bin');$env:Path"

Write-Output "Build environment: Node $nodeVersion; JDK 17; CMake 3.31.6; Ninja $ninjaVersion"
Write-Output "Android SDK: $sdkHome"
Write-Output "Gradle home: $gradleHome"
Write-Output "Project Maven cache: $mavenCache"
