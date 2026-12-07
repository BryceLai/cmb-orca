import { useEffect, useState } from 'react'
import type { OfflineSpeechImportPhase } from '../../../../../shared/orca-profiles/cmb-offline-speech'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { Button } from '../../ui/button'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'

type Props = {
  importOfflineModels: (
    onPhase: (phase: OfflineSpeechImportPhase) => void
  ) => Promise<string | null>
  onImported: (modelId: string) => Promise<void>
}

export function VoiceOfflineModelImport({
  importOfflineModels,
  onImported
}: Props): React.JSX.Element {
  const t = useTranslate()
  const [importPending, setImportPending] = useState(false)
  const [phase, setPhase] = useState<OfflineSpeechImportPhase | null>(null)
  const [showPhase, setShowPhase] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const importing = phase !== null
  useEffect(() => {
    if (!importing) {
      return
    }
    const timer = setTimeout(() => setShowPhase(true), 200)
    return () => clearTimeout(timer)
  }, [importing])

  const importLocalModels = async (): Promise<void> => {
    if (importPending) {
      return
    }
    setImportPending(true)
    setImportError(null)
    try {
      const modelId = await importOfflineModels(setPhase)
      if (modelId) {
        await onImported(modelId)
      }
    } catch (error) {
      setImportError(
        readIpcErrorMessage(error) ??
          t('components.settings.voice.offlineImport.failed', 'Could not import the model ZIP.')
      )
    }
    setPhase(null)
    setShowPhase(false)
    setImportPending(false)
  }

  return (
    <SettingsGroup>
      <SettingsRow
        label={t('components.settings.voice.offlineImport.label', 'Local dictation models')}
        description={t(
          'components.settings.voice.offlineImport.description',
          'Choose the local dictation ZIP from your internal software channel.'
        )}
        control={
          <Button
            variant="outline"
            size="sm"
            disabled={importPending}
            onClick={() => void importLocalModels()}
          >
            {t('components.settings.voice.offlineImport.button', 'Import local models')}
          </Button>
        }
      />
      {showPhase && phase ? (
        <p data-settings-row="" role="status" className="py-2 text-sm text-muted-foreground">
          {phase === 'verifying'
            ? t('components.settings.voice.offlineImport.verifying', 'Verifying model files…')
            : t('components.settings.voice.offlineImport.installing', 'Installing model files…')}
        </p>
      ) : null}
      {importError ? (
        <p data-settings-row="" role="alert" className="py-2 text-sm text-destructive">
          {t(
            'components.settings.voice.offlineImport.retry',
            'Import failed. Get a fresh copy of the local dictation ZIP.'
          )}{' '}
          {importError}
        </p>
      ) : null}
    </SettingsGroup>
  )
}
