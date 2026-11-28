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

$loaderVersion = '1.0.1054.31'
$loaderPackage = Join-Path $staging 'webview2-loader.zip'
$loaderUrl = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$loaderVersion/microsoft.web.webview2.$loaderVersion.nupkg"
Invoke-WebRequest -Uri $loaderUrl -OutFile $loaderPackage
if ((Get-FileHash -LiteralPath $loaderPackage -Algorithm SHA256).Hash -ne
    '0AFE683AA3D143A5F6330DB1CE833C69278B38FE5E1EADEC52F26910AD26E22F') {
    throw "Checksum mismatch for WebView2 SDK $loaderVersion."
}
Expand-Archive -LiteralPath $loaderPackage -DestinationPath (Join-Path $staging 'loader')
$loaderLibDir = Join-Path $staging "loader/build/native/$arch"
if (-not (Test-Path -LiteralPath (Join-Path $loaderLibDir 'WebView2LoaderStatic.lib') -PathType Leaf)) {
    throw "Missing $arch static loader in WebView2 SDK $loaderVersion."
}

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
$overlayPath = Join-Path $staging 'tauri.win7.json'
Set-Content -LiteralPath $overlayPath -Value $overlay

$env:POS_WIN7_BUILD = '1'
pnpm build

# Tauri's build command checks installed rustup targets; Rust only ships Win7 as source.
$env:TAURI_CONFIG = $overlay
# Search the pinned loader before the loader supplied by webview2-com-sys.
$env:CARGO_ENCODED_RUSTFLAGS = @('-C', 'target-feature=+crt-static', '-L', "native=$loaderLibDir") -join [char]31
cargo build --locked --release -Z build-std --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol --target $Target

$appPath = "src-tauri/target/$Target/release/mudita-mart.exe"
$readImports = Join-Path $env:ProgramFiles 'LLVM/bin/llvm-readobj.exe'
$imports = & $readImports --coff-imports $appPath
if ($imports -match '\bEventSetInformation\b') {
    throw 'The Windows 7 executable imports EventSetInformation. Verify which WebView2 loader was linked.'
}

pnpm tauri bundle --target $Target --bundles nsis --config $overlayPath --no-sign

$installers = @(Get-Item "src-tauri/target/$Target/release/bundle/nsis/*-setup.exe")
if ($installers.Count -ne 1) {
    throw 'Expected one NSIS installer.'
}

$installDir = Join-Path $staging 'install-smoke-test'
$install = Start-Process -FilePath $installers[0].FullName -ArgumentList @('/S', "/D=$installDir") -Wait -PassThru
if ($install.ExitCode -ne 0) {
    throw "Silent install failed with exit code $($install.ExitCode)."
}

$installedWebView = Join-Path $installDir "$runtimePath/msedgewebview2.exe"
if (-not (Test-Path -LiteralPath $installedWebView -PathType Leaf)) {
    throw 'The installer did not install WebView2 to the configured directory.'
}

$app = Start-Process -FilePath (Join-Path $installDir 'mudita-mart.exe') -PassThru
try {
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($app.HasExited) {
            throw "The installed app exited with code $($app.ExitCode)."
        }
        $webView = Get-Process -Name msedgewebview2 -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -eq $installedWebView }
        if ($webView -and $app.MainWindowHandle -ne 0) {
            return
        }
        Start-Sleep -Seconds 1
        $app.Refresh()
    }
    throw 'The installed app did not start with the bundled WebView2.'
} finally {
    if (-not $app.HasExited) {
        Stop-Process -Id $app.Id
    }
}
