# Local Windows-only candidate build. This is not a release or publication tool.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$SourceSha,
  [Parameter(Mandatory=$true)][string]$AndroidSdkRoot,
  [Parameter(Mandatory=$true)][string]$Gradle,
  [Parameter(Mandatory=$true)][string]$OutputDirectory,
  [string]$SigningDirectory='',
  [string]$Python='python',
  [ValidateSet(35,36)][int]$TargetSdk=35
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if (!$IsWindows -or $PSVersionTable.PSVersion.Major -lt 7) { throw 'Windows and PowerShell 7 are required.' }
if (Test-Path Env:RENAX_STORE_PASS) { throw 'Remove any pre-existing RENAX_STORE_PASS from this shell before building.' }

function Invoke-Checked([string]$Program,[string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw ('Tool failed: ' + [IO.Path]::GetFileName($Program) + ' (' + $LASTEXITCODE + ')') }
}
function Require-File([string]$Path) {
  $item=Get-Item -LiteralPath $Path -ErrorAction Stop
  if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Expected an ordinary local file.'
  }
  return $item.FullName
}
function Canonical-Path([string]$Path) {
  return [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path))
}
function Is-InDirectory([string]$Child,[string]$Parent) {
  $p=$Parent.TrimEnd([char[]]'\/') + [IO.Path]::DirectorySeparatorChar
  return $Child.Equals($Parent,[StringComparison]::OrdinalIgnoreCase) -or $Child.StartsWith($p,[StringComparison]::OrdinalIgnoreCase)
}
function Assert-LocalDirectory([string]$Directory) {
  if ($Directory.StartsWith('\\')) { throw 'Use an ordinary local directory, not a network path.' }
  $item=Get-Item -LiteralPath $Directory -ErrorAction Stop
  if (!$item.PSIsContainer) { throw 'Expected a local directory.' }
  while ($null -ne $item) {
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Reparse points are not allowed in candidate output or signing paths.' }
    $item=$item.Parent
  }
}
function Assert-Checkout([string]$Repository,[string]$Expected) {
  $top=Invoke-Checked 'git' @('-C',$Repository,'rev-parse','--show-toplevel')
  $topPath=Canonical-Path ([string]$top)
  if (!$topPath.Equals($Repository,[StringComparison]::OrdinalIgnoreCase)) { throw 'Unexpected checkout root.' }
  $head=Invoke-Checked 'git' @('-C',$Repository,'rev-parse','HEAD')
  if (([string]$head).Trim().ToLowerInvariant() -ne $Expected) { throw 'HEAD does not match the authorized source SHA.' }
  $dirty=@(Invoke-Checked 'git' @('-C',$Repository,'status','--porcelain=v1','--untracked-files=all'))
  if ($dirty.Count -ne 0) { throw 'Checkout has tracked or untracked changes; use a clean checkout.' }
}

$repo=Canonical-Path (Join-Path $PSScriptRoot '..\..')
$sha=$SourceSha.ToLowerInvariant()
Assert-Checkout $repo $sha
$cloud=Join-Path $repo 'android\cloud'
$build=Join-Path $cloud 'build'
if (Test-Path -LiteralPath $build) { throw 'The cloud build directory already exists. Preserve or move it first, or use a fresh checkout. No existing build is deleted.' }
$config=Require-File (Join-Path $cloud 'google-services.json')
Invoke-Checked 'git' @('-C',$repo,'check-ignore','--quiet','--','android/cloud/google-services.json')
if (!$SigningDirectory) { $SigningDirectory=Join-Path $repo 'android\signing' }
$signing=Canonical-Path $SigningDirectory
Assert-LocalDirectory $signing
$key=Require-File (Join-Path $signing 'renax-drums.jks')
$protectedPassword=Require-File (Join-Path $signing 'password.dpapi')
# The original signing pair may remain in another local checkout. If it is
# inside this checkout, neither file may be tracked or available for staging.
foreach ($path in @($key,$protectedPassword)) {
  if (Is-InDirectory $path $repo) {
    $relative=[IO.Path]::GetRelativePath($repo,$path).Replace('\','/')
    Invoke-Checked 'git' @('-C',$repo,'check-ignore','--quiet','--',$relative)
  }
}
$sdk=Canonical-Path $AndroidSdkRoot
$tools=Join-Path $sdk 'build-tools\35.0.0'
$null=Require-File (Join-Path $sdk 'platforms\android-36\android.jar')
$aapt2=Require-File (Join-Path $tools 'aapt2.exe')
$apksigner=Require-File (Join-Path $tools 'apksigner.bat')
$zipalign=Require-File (Join-Path $tools 'zipalign.exe')
$gradleProgram=Require-File (Canonical-Path $Gradle)
$javaHome=[Environment]::GetEnvironmentVariable('JAVA_HOME','Process')
if (!$javaHome) { throw 'Set JAVA_HOME to a local JDK 17+ before building.' }
$keytool=Require-File (Join-Path $javaHome 'bin\keytool.exe')
$null=Require-File (Join-Path $javaHome 'bin\javac.exe')
$preflight=Require-File (Join-Path $repo 'android\firebase_preflight.py')
$inspectManifest=Require-File (Join-Path $repo 'android\qa\inspect_cloud_manifest.py')
$audit=Require-File (Join-Path $repo 'android\qa\audit_signed_apk.py')
$output=Canonical-Path $OutputDirectory
if (Is-InDirectory $output $repo) { throw 'Candidate output must be outside the checkout.' }
if (Is-InDirectory $output $signing) { throw 'Candidate output must be outside the original signing directory.' }
if (Test-Path -LiteralPath $output) { throw 'Use a new candidate output directory; nothing existing is overwritten.' }
Assert-LocalDirectory ([IO.Path]::GetDirectoryName($output))
# No -Force: never reuse an existing directory.
$null=New-Item -Path $output -ItemType Directory -ErrorAction Stop
$statusPath=Join-Path $output 'candidate-status.json'
$state=[ordered]@{
  source_sha=$sha; target_sdk=$TargetSdk; state='INCOMPLETE';
  stage='firebase_preflight'; certificate_sha1=$null; certificate_sha256=$null;
  apk_sha256=$null; static_gate='NOT_RUN'; release_ready=$false
}
function Write-Status { $state | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statusPath -Encoding utf8NoBOM }
Write-Status
$oldAndroidHome=[Environment]::GetEnvironmentVariable('ANDROID_HOME','Process')
$oldAndroidSdkRoot=[Environment]::GetEnvironmentVariable('ANDROID_SDK_ROOT','Process')
$oldPythonBytecode=[Environment]::GetEnvironmentVariable('PYTHONDONTWRITEBYTECODE','Process')
$certificate=Join-Path $output 'signer-public.der'
$aligned=Join-Path $output 'candidate-aligned-unsigned.apk'
$candidate=Join-Path $output 'candidate-NOT-RELEASE.apk'
$manifestReport=Join-Path $output 'cloud-manifest-review.json'
$staticReport=Join-Path $output 'signed-apk-audit.json'
$expectedSha1='6aac8956ff0c89eff2de890f0c30867bf6098714'
$expectedSha256='595e5c260d9e1fe7aeb208b59cff873c28eb933f56f1269067c19878c71eaa2a'
$secure=$null
try {
  Invoke-Checked $Python @($preflight,$config)
  # The actual build sees the local Firebase config, never the signing password.
  $state.stage='unsigned_gradle_build'; Write-Status
  $env:ANDROID_HOME=$sdk
  $env:ANDROID_SDK_ROOT=$sdk
  # The native preflight imports code from android/. Keep generated .pyc
  # files out of the clean checkout without changing Git ignore rules.
  $env:PYTHONDONTWRITEBYTECODE='1'
  Push-Location $repo
  try {
    Invoke-Checked $gradleProgram @('-p',$cloud,('-PrenaxPython='+$Python),('-PrenaxTargetSdk='+$TargetSdk),'--no-daemon','--no-build-cache','assembleRelease')
  } finally { Pop-Location }
  Assert-Checkout $repo $sha
  $apks=@(Get-ChildItem -LiteralPath (Join-Path $build 'outputs\apk\release') -Filter '*-release-unsigned.apk' -File)
  if ($apks.Count -ne 1) { throw 'Expected exactly one unsigned release APK.' }
  $unsigned=Require-File $apks[0].FullName

  # Inspect the packaged merged-manifest XML emitted by the exact build, not a
  # source template. No silent fallback to a different/intermediate manifest.
  $state.stage='packaged_manifest_review'; Write-Status
  $manifests=@(Get-ChildItem -LiteralPath (Join-Path $build 'intermediates\packaged_manifests\release') -Filter 'AndroidManifest.xml' -Recurse -File)
  if ($manifests.Count -ne 1) { throw 'Expected exactly one release packaged manifest.' }
  Invoke-Checked $Python @($inspectManifest,'--manifest',$manifests[0].FullName,'--report',$manifestReport)
  $review=Get-Content -LiteralPath $manifestReport -Raw | ConvertFrom-Json
  if ($review.structural_gate -ne 'PASS' -or $review.release_ready -ne $false) { throw 'Packaged manifest structural review failed.' }
  if (@($review.permissions_requiring_review).Count -ne 0) {
    Write-Warning 'New permissions require review; see cloud-manifest-review.json. No signing was attempted.'
    throw 'Unreviewed permissions in the packaged manifest.'
  }
  if (@($review.exported_components_requiring_review).Count -ne 0) {
    Write-Warning 'Additional exported SDK components require independent review before any release; see cloud-manifest-review.json.'
  }

  $state.stage='alignment'; Write-Status
  Invoke-Checked $zipalign @('-P','16','-f','4',$unsigned,$aligned)
  Invoke-Checked $zipalign @('-c','-P','16','4',$aligned)

  $state.stage='original_certificate_check_and_signing'; Write-Status
  # DPAPI decryption is possible only under the trusted Windows account that
  # created this original password file. Never generate or copy a new key.
  # Password enters an ephemeral environment variable ONLY for the two tools
  # that need it. Never pass it directly as a command argument or print it.
  try {
    $secure=(Get-Content -LiteralPath $protectedPassword -Raw).Trim() | ConvertTo-SecureString
    $env:RENAX_STORE_PASS=([Management.Automation.PSCredential]::new('renaxdrums',$secure)).GetNetworkCredential().Password
    Invoke-Checked $keytool @('-exportcert','-keystore',$key,'-alias','renaxdrums','-storepass:env','RENAX_STORE_PASS','-file',$certificate)
    $state.certificate_sha1=(Get-FileHash -LiteralPath $certificate -Algorithm SHA1).Hash.ToLowerInvariant()
    $state.certificate_sha256=(Get-FileHash -LiteralPath $certificate -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($state.certificate_sha1 -ne $expectedSha1 -or $state.certificate_sha256 -ne $expectedSha256) { throw 'Original signing certificate does not match RENAX.' }
    Write-Status
    Invoke-Checked $apksigner @('sign','--ks',$key,'--ks-key-alias','renaxdrums','--ks-pass','env:RENAX_STORE_PASS','--key-pass','env:RENAX_STORE_PASS','--v2-signing-enabled','true','--v3-signing-enabled','true','--v4-signing-enabled','false','--out',$candidate,$aligned)
  } finally {
    Remove-Item Env:RENAX_STORE_PASS -ErrorAction SilentlyContinue
    if ($null -ne $secure) { $secure.Dispose(); $secure=$null }
  }

  $state.stage='signed_apk_static_audit'; Write-Status
  $state.apk_sha256=(Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant()
  Write-Status
  Invoke-Checked $Python @($audit,'--apk',$candidate,'--prepared-assets',(Join-Path $build 'generated\renax\main\assets'),'--aapt2',$aapt2,'--apksigner',$apksigner,'--zipalign',$zipalign,'--target-sdk',[string]$TargetSdk,'--report',$staticReport)
  $result=Get-Content -LiteralPath $staticReport -Raw | ConvertFrom-Json
  if ($result.static_gate -ne 'PASS' -or $result.release_ready -ne $false -or $result.apk_sha256 -ne $state.apk_sha256 -or (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant() -ne $state.apk_sha256) { throw 'Static audit failed or candidate changed.' }
  $state.static_gate='PASS'; $state.state='STATIC_PASS_NOT_RELEASE'; $state.stage='dynamic_and_independent_audit_required'; Write-Status
  Write-Host 'Signed candidate passed static audit only. NOT release-ready; keep it private.'
} catch {
  $state.state='FAILED_NOT_RELEASE'
  if (Test-Path -LiteralPath $staticReport) { $state.static_gate='FAIL_OR_INCOMPLETE' }
  Write-Status
  # Never echo exception text from password/config handling or external commands.
  Write-Error ('Candidate preparation failed at stage: '+$state.stage+'. Inspect only non-sensitive diagnostics. Nothing is release-ready.') -ErrorAction Continue
  exit 1
} finally {
  Remove-Item Env:RENAX_STORE_PASS -ErrorAction SilentlyContinue
  if ($null -ne $secure) { $secure.Dispose() }
  if ($null -eq $oldAndroidHome) { Remove-Item Env:ANDROID_HOME -ErrorAction SilentlyContinue } else { $env:ANDROID_HOME=$oldAndroidHome }
  if ($null -eq $oldAndroidSdkRoot) { Remove-Item Env:ANDROID_SDK_ROOT -ErrorAction SilentlyContinue } else { $env:ANDROID_SDK_ROOT=$oldAndroidSdkRoot }
  if ($null -eq $oldPythonBytecode) { Remove-Item Env:PYTHONDONTWRITEBYTECODE -ErrorAction SilentlyContinue } else { $env:PYTHONDONTWRITEBYTECODE=$oldPythonBytecode }
}
