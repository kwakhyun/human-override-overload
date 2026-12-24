# Install only the pinned, checksum-verified Windows x64 portable build.
# No global PATH, registry, package manager, or MCP configuration changes.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$toolchain = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'toolchain.json') -Raw | ConvertFrom-Json
$pin = $toolchain.vectorcraft.windowsX64
$toolRoot = [IO.Path]::GetFullPath((Join-Path $repositoryRoot '.codex-tools/artcraft'))
function Assert-LocalToolPath([string] $Candidate) {
  $full = [IO.Path]::GetFullPath($Candidate)
  if (-not $full.StartsWith($toolRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -and $full -ne $toolRoot) {
    throw "Tool destination escapes local .codex-tools/artcraft: $full"
  }
  # Check from repository to target: a junction must not redirect local installation.
  $current = $full
  while ($current -ne $repositoryRoot) {
    if (Test-Path -LiteralPath $current) {
      if ((Get-Item -LiteralPath $current -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing linked tool destination: $current" }
    }
    $parent = [IO.Path]::GetDirectoryName($current)
    if (-not $parent -or $parent -eq $current) { throw "Cannot resolve local tool destination: $full" }
    $current = $parent
  }
  return $full
}
function Assert-Hash([string] $File, [string] $Expected) {
  if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Expected.ToLowerInvariant()) {
    throw "Checksum mismatch; retained for inspection without executing: $File"
  }
}
if ([Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne [Runtime.InteropServices.Architecture]::X64) {
  throw 'This project pins the Windows x64 executable. Other platforms require a reviewed toolchain pin.'
}
$installDirectory = Assert-LocalToolPath (Join-Path $toolRoot $pin.directory)
$executable = Assert-LocalToolPath (Join-Path $installDirectory $pin.executable)
if (Test-Path -LiteralPath $installDirectory) {
  if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) { throw "Existing install is incomplete; inspect it before replacing: $installDirectory" }
  Assert-Hash $executable $pin.executableSha256
  Write-Output "Verified existing VectorCraft $($toolchain.vectorcraft.version): $executable"
  return
}
New-Item -ItemType Directory -Force -Path $toolRoot | Out-Null
$downloadDirectory = Assert-LocalToolPath (Join-Path $toolRoot 'downloads')
New-Item -ItemType Directory -Force -Path $downloadDirectory | Out-Null
$archive = Assert-LocalToolPath (Join-Path $downloadDirectory ([IO.Path]::GetFileName(([Uri] $pin.url).AbsolutePath)))
if (-not (Test-Path -LiteralPath $archive)) {
  $partial = Assert-LocalToolPath ($archive + '.' + [Guid]::NewGuid().ToString('N') + '.partial')
  Invoke-WebRequest -Uri $pin.url -OutFile $partial
  Assert-Hash $partial $pin.archiveSha256
  Move-Item -LiteralPath $partial -Destination $archive
}
Assert-Hash $archive $pin.archiveSha256
$staging = Assert-LocalToolPath (Join-Path $toolRoot ('staging-' + [Guid]::NewGuid().ToString('N')))
New-Item -ItemType Directory -Path $staging | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
  foreach ($entry in $zip.Entries) {
    $target = [IO.Path]::GetFullPath((Join-Path $staging $entry.FullName))
    if (-not $target.StartsWith($staging + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "Archive entry escapes staging: $($entry.FullName)" }
  }
} finally { $zip.Dispose() }
Expand-Archive -LiteralPath $archive -DestinationPath $staging
$unpacked = Assert-LocalToolPath (Join-Path $staging $pin.directory)
$unpackedExecutable = Assert-LocalToolPath (Join-Path $unpacked $pin.executable)
Assert-Hash $unpackedExecutable $pin.executableSha256
# Both absolute paths have been checked inside this repository before the directory move.
$null = Assert-LocalToolPath $unpacked
$null = Assert-LocalToolPath $installDirectory
Move-Item -LiteralPath $unpacked -Destination $installDirectory
Assert-Hash $executable $pin.executableSha256
Write-Output "Installed and verified VectorCraft $($toolchain.vectorcraft.version): $executable"
