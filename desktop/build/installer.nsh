; Windows installer: new installs default to C:\Games\Sudeshans Roar (the folder page still lets the
; player pick another). electron-builder's installer takes its starting folder from the InstallLocation
; it remembers in the registry, so on a first install we put the default there before it looks.
; An existing install keeps its folder: auto updates (--updated /S) always land where the game already is.
!macro preInit
  SetRegView 64
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $1 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  SetRegView 32
  ReadRegStr $2 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $3 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCmp "$0$1$2$3" "" 0 brsKeepFolder
    SetRegView 64
    WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\Games\Sudeshans Roar"
    WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\Games\Sudeshans Roar"
    SetRegView 32
    WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\Games\Sudeshans Roar"
    WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\Games\Sudeshans Roar"
  brsKeepFolder:
!macroend
