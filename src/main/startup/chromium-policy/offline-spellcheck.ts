import { app } from 'electron'

export function configureOfflineSpellcheck(): void {
  if (process.platform === 'darwin') {
    return
  }
  // Electron's Hunspell can fetch missing dictionaries when a session first creates a renderer.
  app.on('session-created', (session) => {
    session.setSpellCheckerEnabled(false)
    session.setSpellCheckerLanguages([])
  })
}
