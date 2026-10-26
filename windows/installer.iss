#define AppVersion "0.1.0"
[Setup]
AppId={{79D9120F-C194-48E6-89DE-A0A275980AB6}
AppName=Planens Menysystem
AppVersion={#AppVersion}
AppPublisher=Planens Restaurang
DefaultDirName={localappdata}\Programs\Planens Menysystem
DefaultGroupName=Planens Menysystem
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\release
OutputBaseFilename=Planens-Menysystem-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
[Languages]
Name: "swedish"; MessagesFile: "compiler:Languages\Swedish.isl"
[Tasks]
Name: "desktopicon"; Description: "Skapa genvägar på skrivbordet"; Flags: checkedonce
Name: "autostart"; Description: "Starta menyvisningen automatiskt vid Windowsinloggning"; Flags: checkedonce
[Files]
Source: "..\release\windows\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\Hantera menyer"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"""; WorkingDir: "{app}"
Name: "{group}\Visa meny på skärm"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"" -Screen"; WorkingDir: "{app}"
Name: "{autodesktop}\Hantera menyer"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"""; Tasks: desktopicon
Name: "{autodesktop}\Visa meny på skärm"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"" -Screen"; Tasks: desktopicon
[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "PlanensMenysystem"; ValueData: """{sys}\WindowsPowerShell\v1.0\powershell.exe"" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"" -Screen"; Tasks: autostart; Flags: uninsdeletevalue
[Run]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\Start-Planens.ps1"""; Description: "Öppna Hantera menyer"; Flags: postinstall nowait skipifsilent
