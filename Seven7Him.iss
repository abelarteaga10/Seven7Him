; Crear-Instalador.cjs suministra la versión, el EXE de Tauri y el directorio de salida.
#if Ver < EncodeVer(7, 0, 0)
  #error Se requiere Inno Setup 7
#endif

[Setup]
AppId=com.arteaga.seven7him
AppName=Seven7Him
AppVersion={#AppVersion}
SetupArchitecture=x64
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\Seven7Him
DefaultGroupName=Seven7Him
DisableDirPage=no
DisableProgramGroupPage=yes
AllowNoIcons=yes
UninstallDisplayIcon={app}\seven7him.exe
SetupIconFile=src-tauri\icons\icon.ico
WizardStyle=modern
UseSetupLdr=x64
DiskSpanning=no
Compression=lzma2/fast
SolidCompression=no
OutputBaseFilename=Seven7Him-{#AppVersion}-x64

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "src-tauri\audio\*.mp3"; DestDir: "{app}\audio"; Flags: ignoreversion nocompression
Source: "src-tauri\Instrumentales\*.mp3"; DestDir: "{app}\Instrumentales"; Flags: ignoreversion nocompression
Source: "src-tauri\fondos\*"; DestDir: "{app}\fondos"; Flags: ignoreversion recursesubdirs nocompression
Source: "src-tauri\motor\*"; DestDir: "{app}\motor"; Flags: ignoreversion recursesubdirs
Source: "src-tauri\Biblioteca\*"; DestDir: "{app}\Biblioteca"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist
Source: "src-tauri\carpetas.txt"; DestDir: "{app}"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "src-tauri\Himnario.html"; DestDir: "{app}"; Flags: ignoreversion

[Dirs]
Name: "{app}\Biblioteca"

[Icons]
Name: "{group}\Seven7Him"; Filename: "{app}\seven7him.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\Seven7Him"; Filename: "{app}\seven7him.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\seven7him.exe"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,Seven7Him}"; Flags: nowait postinstall skipifsilent

[Code]
function HasWebView2(RootKey: Integer): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(RootKey,
    'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
    'pv', Version) and (Version <> '') and (Version <> '0.0.0.0');
end;

function InitializeSetup(): Boolean;
begin
  Result := HasWebView2(HKLM32) or HasWebView2(HKCU);
  if not Result then
    SuppressibleMsgBox('Seven7Him necesita Microsoft Edge WebView2 Runtime. ' +
      'Instala la versión Evergreen desde https://developer.microsoft.com/microsoft-edge/webview2/ ' +
      'y vuelve a ejecutar este archivo.', mbError, MB_OK, IDOK);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if FileExists(ExpandConstant('{app}\tauri.conf.json')) then
    Result := 'Elige una carpeta de instalación distinta de la carpeta del proyecto.';
end;
