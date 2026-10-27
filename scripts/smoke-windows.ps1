$ErrorActionPreference = 'Stop'
$tokens=$null; $parseErrors=$null
[System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PWD 'windows\Start-Planens.ps1'),[ref]$tokens,[ref]$parseErrors) | Out-Null
if ($parseErrors.Count -gt 0) { throw ($parseErrors | Out-String) }
$testPath=Join-Path ([System.IO.Path]::GetTempPath()) ('planens-package-test-'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $testPath | Out-Null
$env:PLANENS_DATA_DIR=$testPath
$env:PLANENS_PORT='43213'
$process=$null
try {
    $node=Join-Path $PWD 'release\windows\runtime\node.exe'
    $app=Join-Path $PWD 'release\windows\app\server.mjs'
    $process=Start-Process -FilePath $node -ArgumentList ('"'+$app+'"') -PassThru -WindowStyle Hidden
    $ok=$false
    for($i=0;$i -lt 50;$i++) {
        Start-Sleep -Milliseconds 200
        try { $health=Invoke-RestMethod 'http://127.0.0.1:43213/api/health'; if($health.app -eq 'planens-menysystem') {$ok=$true;break} } catch {}
    }
    if(-not $ok){throw 'Det paketerade programmet kunde inte starta.'}
    $entries=Invoke-RestMethod 'http://127.0.0.1:43213/api/entries'
    if($entries.Count -ne 7){throw 'Exempelmenyerna saknas.'}
    $settings=Invoke-RestMethod 'http://127.0.0.1:43213/api/settings'
    if($settings.backgroundColor -ne '#292D30'){throw 'Gemensamma inställningar saknas.'}
    if($health.version -ne '0.2.0'){throw 'Fel programversion.'}
    if(@($entries | Where-Object {$_.draft.group -eq 'tips'}).Count -ne 1){throw 'Tipsmenyn saknas.'}
    $web=Invoke-WebRequest 'http://127.0.0.1:43213/'
    if($web.StatusCode -ne 200 -or $web.Content -notmatch 'Planens'){throw 'Gränssnittet saknas i paketet.'}
    & ./windows/Stop-Planens.ps1 -InstallPath (Join-Path $PWD 'release\windows')
    $process.Refresh()
    if(-not $process.HasExited){throw 'Uppdateringen kunde inte stoppa den paketerade servern.'}
    Write-Host 'Windows package smoke test OK: Node, SQLite, three groups, settings, frontend and update stop script.'
} finally {
    if($process -and -not $process.HasExited){Stop-Process -Id $process.Id -Force}
    Remove-Item -Path $testPath -Recurse -Force -ErrorAction SilentlyContinue
}
