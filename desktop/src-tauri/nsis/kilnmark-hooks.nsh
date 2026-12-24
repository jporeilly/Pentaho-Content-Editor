; The Kilnmark edition's words for the setup wizard, then the hooks
; every edition shares.
;
; tauri.kilnmark.conf.json names this file as its installerHooks, so
; installer.nsi includes it near its top. hooks.nsh gives each
; PCE_EDITION_* name the default edition's value when nothing has
; defined it; define here every such name whose default would name
; another product. See docs/EDITIONS.md.
;
; ${__FILEDIR__}, not a bare name: !include resolves against the
; COMPILED script, which Tauri copies into its target tree, and
; hooks.nsh is not copied with it.

!define PCE_EDITION_HINT_ROOT "SOFTWARE\Kilnmark"
!define PCE_EDITION_HINT_KEY "SOFTWARE\Kilnmark\ContentEditor"
!define PCE_EDITION_MANAGER "Kilnmark Content Manager"
!define PCE_EDITION_ID "com.kilnmark.content-editor"

!include "${__FILEDIR__}\hooks.nsh"
