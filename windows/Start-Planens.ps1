param([switch]$Screen)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$address = 'http://127.0.0.1:43187'
$dataPath = Join-Path $env:LOCALAPPDATA 'Planens Menysystem\Data'
New-Item -ItemType Directory -Force -Path $dataPath | Out-Null
$mutex = New-Object System.Threading.Mutex($false, 'Local\PlanensMenuLauncher')
$locked = $false
try {
    $locked = $mutex.WaitOne(20000)
    if (-not $locked) { throw 'Programmet startar redan. Försök igen om en stund.' }
    $running = $false
    try { $health = Invoke-RestMethod "$address/api/health" -TimeoutSec 2; if ($health.app -eq 'planens-menysystem') { $running = $true } else { throw 'Porten används av ett annat program.' } } catch { if ($_.Exception.Message -eq 'Porten används av ett annat program.') { throw } }
    if (-not $running) {
        $env:PLANENS_DATA_DIR = $dataPath
        Start-Process -FilePath (Join-Path $root 'runtime\node.exe') -ArgumentList ('"' + (Join-Path $root 'app\server.mjs') + '"') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $dataPath 'server.log') -RedirectStandardError (Join-Path $dataPath 'server-error.log')
        for ($i=0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 300
            try { $health = Invoke-RestMethod "$address/api/health" -TimeoutSec 1; if ($health.app -eq 'planens-menysystem') { $running=$true; break } } catch { }
        }
        if (-not $running) { throw 'Menysystemet kunde inte starta. Läs server-error.log i datamappen eller kontakta den som installerade programmet.' }
    }
} catch {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show($_.Exception.Message, 'Planens Menysystem') | Out-Null
    exit 1
} finally { if ($locked) { $mutex.ReleaseMutex() }; $mutex.Dispose() }
if ($health.version -ne '0.2.1') {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show('En äldre version körs fortfarande. Starta om datorn och öppna programmet igen.', 'Planens Menysystem') | Out-Null
    exit 1
}
if ($Screen) {
    $edge = @((Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe')) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($edge) { Start-Process $edge -ArgumentList "--kiosk $address/screen --edge-kiosk-type=fullscreen --no-first-run --user-data-dir=`"$dataPath\edge-screen`"" }
    else { Start-Process "$address/screen" }
} else { Start-Process $address }
