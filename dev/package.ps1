param(
  [Parameter(Mandatory = $true)]
  [string]$Destination
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$archivePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
if ([IO.Path]::GetExtension($archivePath) -ine '.zip') { throw 'Destination must end in .zip.' }
if (Test-Path -LiteralPath $archivePath) { throw "Archive already exists: $archivePath" }

$assetRoot = Join-Path $projectRoot 'assets/boss-candidates-20261207-v2'
$files = @(
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'assets/tower-050') -Filter '*.js' -File
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'assets/strips') -Filter '*.png' -File
  foreach ($n in @(3,4,12,14,17,22,23,24)) {
    Get-Item -LiteralPath (Join-Path $projectRoot "assets/strips/$n.webp")
  }
  Get-Item -LiteralPath (Join-Path $projectRoot 'assets/ring-tomori.png'), (Join-Path $projectRoot 'assets/live-stage.png')
  foreach ($image in @('01.png','02.png','03.png','tomori.png','tomori-pixel.png')) {
    Get-Item -LiteralPath (Join-Path $projectRoot "assets/maple-album/$image")
  }
  $guide = Join-Path $projectRoot 'docs/guide.md'
  if (Test-Path -LiteralPath $guide) { Get-Item -LiteralPath $guide }
  Get-Item -LiteralPath (Join-Path $projectRoot 'index.html'), (Join-Path $projectRoot 'styles.css'), (Join-Path $projectRoot 'README.md'), (Join-Path $projectRoot 'CHANGELOG.md'), (Join-Path $projectRoot 'STORY.md')
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'src') -Filter '*.js' -File
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'src') -Filter '*.css' -File
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'dev') -Filter '*.js' -File
  Get-Item -LiteralPath $PSCommandPath
  Get-ChildItem -LiteralPath (Join-Path $projectRoot 'docs/shots') -Filter '*.png' -File
  Get-Item -LiteralPath (Join-Path $projectRoot 'assets/story/theatre.html')
  Get-Item -LiteralPath (Join-Path $projectRoot 'assets/maple-grove.png'), (Join-Path $projectRoot 'assets/maple-comic.png')
  Get-Item -LiteralPath (Join-Path $projectRoot 'assets/ring-basement.png'), (Join-Path $projectRoot 'assets/ring-shop.png'), (Join-Path $projectRoot 'assets/ring-friends.png'), (Join-Path $projectRoot 'assets/opening-1.png'), (Join-Path $projectRoot 'assets/opening-2.png'), (Join-Path $projectRoot 'assets/opening-3.png'), (Join-Path $projectRoot 'assets/tutorial-faces.png')
  Get-Item -LiteralPath (Join-Path $assetRoot 'manifest.json')
  Get-ChildItem -LiteralPath $assetRoot -Filter '*.png' -File -Recurse
) | Sort-Object FullName

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stagedArchive = $archivePath + '.partial-' + [Guid]::NewGuid().ToString('N')
try {
  $zip = [IO.Compression.ZipFile]::Open($stagedArchive, [IO.Compression.ZipArchiveMode]::Create)
  try {
    # Never distribute personal tracks. Keep the optional loader valid offline.
    [void]$zip.CreateEntry('Backstage-Blackout/assets/local-set.js')
    foreach ($file in $files) {
      $relative = $file.FullName.Substring($projectRoot.Length + 1).Replace('\', '/')
      $entry = 'Backstage-Blackout/' + $relative
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entry, [IO.Compression.CompressionLevel]::Optimal)
    }
  } finally {
    $zip.Dispose()
  }
  Move-Item -LiteralPath $stagedArchive -Destination $archivePath
} finally {
  if (Test-Path -LiteralPath $stagedArchive) { Remove-Item -LiteralPath $stagedArchive }
}

Get-Item -LiteralPath $archivePath | Select-Object FullName, Length
