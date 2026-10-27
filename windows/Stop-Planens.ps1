param([Parameter(Mandatory=$true)][string]$InstallPath)
$ErrorActionPreference = 'Stop'
# Stop only the Node runtime inside this installation, never other Node programs.
$nodePath = [System.IO.Path]::GetFullPath((Join-Path $InstallPath 'runtime\node.exe'))
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
    $_.ExecutablePath -and [System.String]::Equals($_.ExecutablePath, $nodePath, [System.StringComparison]::OrdinalIgnoreCase)
} | ForEach-Object {
    $running = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue
    if ($running) {
        Stop-Process -Id $running.Id -Force
        $running.WaitForExit(10000) | Out-Null
    }
}
