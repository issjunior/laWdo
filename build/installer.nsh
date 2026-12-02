!include "WordFunc.nsh"

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    ShowInstDetails show
  !endif
!macroend

!macro customPageAfterChangeDir
  Function mostrarDetalhesInicio
    SetDetailsPrint both
    DetailPrint "Preparando a instalação do laWdo ${VERSION}."
    DetailPrint "Local de instalação: $INSTDIR"
    DetailPrint "Copiando os arquivos do programa. Esta etapa pode levar alguns instantes."
  FunctionEnd

  !define MUI_PAGE_HEADER_TEXT "Instalando o laWdo ${VERSION}"
  !define MUI_PAGE_HEADER_SUBTEXT "Aguarde. Laudos, imagens e configurações locais não serão alterados."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW mostrarDetalhesInicio
  !define MUI_INSTFILESPAGE_FINISHHEADER_TEXT "laWdo ${VERSION} instalado"
  !define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT "Os arquivos do programa foram instalados com sucesso."
  !define MUI_FINISHPAGE_TITLE "laWdo ${VERSION} instalado"
  !define MUI_FINISHPAGE_TEXT "A instalação foi concluída.$\r$\n$\r$\nA instalação não altera seus laudos, imagens, credenciais e configurações locais.$\r$\n$\r$\nClique em Concluir para fechar o instalador."
!macroend

!macro customInstall
  SetDetailsPrint both
  DetailPrint "Arquivos do programa instalados."
  ${if} ${FileExists} "$newStartMenuLink"
    DetailPrint "Atalho criado no menu Iniciar."
  ${endif}
  ${if} ${FileExists} "$newDesktopLink"
    DetailPrint "Atalho criado na área de trabalho."
  ${endif}
  DetailPrint "Dados locais do laWdo mantidos sem alteração."
  DetailPrint "Instalação concluída."
!macroend

!macro customInit
  ${ifNot} ${isUpdated}
    ReadRegStr $R0 HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
    ${if} $R0 != ""
      ClearErrors
      ${VersionCompare} "$R0" "${VERSION}" $R1
      ${if} ${Errors}
        MessageBox MB_OK|MB_ICONEXCLAMATION "A versão instalada do laWdo é inválida. A instalação foi interrompida para proteger seus dados. Desinstale a versão atual ou contate o suporte."
        Abort
      ${endif}
      ${if} $R1 == 1
        MessageBox MB_OK|MB_ICONSTOP "Não é possível instalar a versão ${VERSION} porque a versão $R0 já está instalada. O downgrade foi bloqueado para proteger os dados locais."
        Abort
      ${endif}
      ${if} $R1 == 0
        MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "A versão ${VERSION} do laWdo já está instalada. Deseja reparar os arquivos do programa mantendo todos os dados locais?" IDOK +2
        Abort
      ${endif}
    ${endif}
  ${endif}
!macroend

!macro customUnInit
  ${if} ${isUpdated}
    ClearErrors
    ${GetParameters} $R0
    ${GetOptions} $R0 "--delete-app-data" $R1
    ${ifNot} ${Errors}
      DetailPrint "A atualização não permite excluir dados locais."
      Abort
    ${endif}
  ${endif}
!macroend

!macro customUnInstallSection
  Section "un.Excluir todos os dados locais do laWdo (laudos, imagens, credenciais e configurações)" un.excluirDadosLocais
    ${ifNot} ${isUpdated}
      ${if} ${Silent}
        ClearErrors
        ${GetParameters} $R0
        ${GetOptions} $R0 "--delete-app-data" $R1
        ${if} ${Errors}
          DetailPrint "Dados locais preservados no modo silencioso."
          Goto un.excluirDadosLocais_concluida
        ${endif}
      ${endif}

      ${if} $installMode == "all"
        SetShellVarContext current
      ${endif}
      RMDir /r "$APPDATA\laWdo"
      RMDir /r "$APPDATA\laudo-pericial-electron"
      ${if} $installMode == "all"
        SetShellVarContext all
      ${endif}
      DetailPrint "Todos os dados locais do laWdo foram excluídos."

      un.excluirDadosLocais_concluida:
    ${endif}
  SectionEnd
!macroend
