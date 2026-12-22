# AstroSaathi UI Alignment & Typography Guardrail Check
# Usage: pwsh scripts/check-ui-standards.ps1 (or Windows PowerShell 5.1)
param(
  [switch]$Strict
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$featuresPath = Join-Path $root 'lib\features'
$files = Get-ChildItem -Path $featuresPath -Recurse -Filter '*.dart'

$checks = @(
  @{ Name = 'Banned legacy fonts (outfit/plusJakartaSans/firaCode/jetBrainsMono)'; Pattern = 'GoogleFonts\.(outfit|plusJakartaSans|firaCode|jetBrainsMono)\(' },
  @{ Name = 'Raw AppBar() (prefer AstroAppBar / AstroDetailScaffold)'; Pattern = '\bAppBar\(' },
  @{ Name = 'SafeArea(bottom: false) (only valid in 5 MainScreen tab roots)'; Pattern = 'SafeArea\([^)]*bottom:\s*false' },
  @{ Name = 'Sub-11sp font sizes'; Pattern = 'fontSize:\s*(8|9|10)(\.\d+)?\b' },
  @{ Name = 'Locked maxScaleFactor: 1.0'; Pattern = 'maxScaleFactor:\s*1\.0\b' }
)

$failed = 0
foreach ($chk in $checks) {
  $hits = $files | Select-String -Pattern $chk.Pattern
  if ($hits) {
    Write-Host "[WARN] $($chk.Name): $($hits.Count) hit(s)" -ForegroundColor Yellow
    $hits | Select-Object -First 8 | ForEach-Object {
      $rel = $_.Path.Replace($root + '\', '')
      Write-Host "       $rel`:$($_.LineNumber): $($_.Line.Trim())"
    }
    if ($hits.Count -gt 8) {
      Write-Host "       ... and $($hits.Count - 8) more"
    }
    if ($Strict) { $failed++ }
  } else {
    Write-Host "[PASS] $($chk.Name): 0 hits" -ForegroundColor Green
  }
}

# Also check lib/main.dart for maxScaleFactor
$mainHits = Select-String -Path (Join-Path $root 'lib\main.dart') -Pattern 'maxScaleFactor:\s*1\.0\b'
if ($mainHits) {
  Write-Host "[FAIL] lib\main.dart locks maxScaleFactor: 1.0" -ForegroundColor Red
  $failed++
} else {
  Write-Host "[PASS] lib\main.dart allows dynamic font scaling" -ForegroundColor Green
}

if ($failed -gt 0) {
  exit 1
}
exit 0
