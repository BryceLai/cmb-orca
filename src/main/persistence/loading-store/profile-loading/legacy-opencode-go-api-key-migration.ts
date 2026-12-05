import type { ProtectedSecretPersistence } from '../../../credentials/protected-secret-persistence'

// Only migration reads the former encrypted settings slot.
export const LEGACY_OPENCODE_GO_API_KEY_SLOT = 'settings.opencodeGoApiKey'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Legacy storage accepted plaintext key-shaped values after decryption failure.
function isLegacyPlaintextOpenCodeGoApiKey(value: string): boolean {
  return /^(?:oc_)?sk[-_][A-Za-z0-9._-]+$/.test(value.trim())
}

/** Retain ciphertext outside settings until migration can move the key into main-owned storage. */
export function retainLegacyOpenCodeGoApiKey(
  settings: unknown,
  secrets: Pick<ProtectedSecretPersistence, 'encrypt' | 'retainSealed'>
): void {
  if (!isRecord(settings) || !('opencodeGoApiKey' in settings)) {
    return
  }
  const sealed = settings.opencodeGoApiKey
  // Settings reach renderers and remote clients; never expose the retained key there.
  delete settings.opencodeGoApiKey
  if (typeof sealed !== 'string' || !sealed) {
    return
  }
  if (!isLegacyPlaintextOpenCodeGoApiKey(sealed)) {
    secrets.retainSealed(LEGACY_OPENCODE_GO_API_KEY_SLOT, sealed)
    return
  }
  // Headless-only profiles may never migrate; seal their legacy plaintext now.
  const encrypted = secrets.encrypt(LEGACY_OPENCODE_GO_API_KEY_SLOT, sealed)
  secrets.retainSealed(
    LEGACY_OPENCODE_GO_API_KEY_SLOT,
    encrypted.degraded ? sealed : encrypted.blob
  )
}
