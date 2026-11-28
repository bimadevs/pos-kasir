param(
    [Parameter(Mandatory)]
    [ValidateSet('i686-win7-windows-msvc', 'x86_64-win7-windows-msvc')]
    [string]$Target
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$arch = 'x64'
$sha256 = '7622281CF83DE1A35E3A471F432F7A897D65F0A7D3975DF08512B7B253DD45C7'
if ($Target -eq 'i686-win7-windows-msvc') {
    $arch = 'x86'
    $sha256 = 'C507E0DF03FE941F6669B74FAF713545708653D568D1DCE1E683CBE707382253'
}

$version = '109.0.1518.78'
$runtimeFolder = "Microsoft.WebView2.FixedVersionRuntime.$version.$arch"
$staging = New-Item -ItemType Directory -Path (Join-Path $env:RUNNER_TEMP $runtimeFolder)
$cab = Join-Path $staging "$runtimeFolder.cab"
$url = "https://github.com/westinyang/WebView2RuntimeArchive/releases/download/$version/$runtimeFolder.cab"
Invoke-WebRequest -Uri $url -OutFile $cab

if ((Get-FileHash -LiteralPath $cab -Algorithm SHA256).Hash -ne $sha256) {
    throw "Checksum mismatch for $runtimeFolder."
}
$signature = Get-AuthenticodeSignature -LiteralPath $cab
if ($signature.Status -ne 'Valid' -or
    $signature.SignerCertificate.GetNameInfo('SimpleName', $false) -ne 'Microsoft Corporation' -or
    -not $signature.TimeStamperCertificate) {
    throw "Expected a valid timestamped Microsoft signature for $runtimeFolder. Status: $($signature.StatusMessage)"
}

$runtimeParent = New-Item -ItemType Directory -Force -Path 'src-tauri/win7-runtime'
expand.exe $cab -F:* $runtimeParent.FullName
$runtimePath = "win7-runtime/$runtimeFolder"
if (-not (Test-Path -LiteralPath "src-tauri/$runtimePath/msedgewebview2.exe" -PathType Leaf)) {
    throw "The extracted WebView2 runtime is incomplete."
}

$overlay = @{
    bundle = @{ windows = @{ webviewInstallMode = @{
        type = 'fixedRuntime'
        path = $runtimePath
    } } }
} | ConvertTo-Json -Depth 5 -Compress

$env:POS_WIN7_BUILD = '1'
pnpm build

# Tauri's build command checks installed rustup targets; Rust only ships Win7 as source.
$env:TAURI_CONFIG = $overlay
$env:RUSTFLAGS = '-C target-feature=+crt-static'
cargo build --locked --release -Z build-std --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --target $Target
pnpm tauri bundle --target $Target --bundles nsis --config $overlay --no-sign
