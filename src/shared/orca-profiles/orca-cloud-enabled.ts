declare const CMB_ORCA_CLOUD_ENABLED: boolean

// Electron sets this at build time. Unbundled modules keep the upstream capability for tests.
export const ORCA_CLOUD_ENABLED =
  typeof CMB_ORCA_CLOUD_ENABLED === 'boolean' ? CMB_ORCA_CLOUD_ENABLED : true
