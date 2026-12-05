declare const CMB_ORCA_CLOUD_ENABLED: boolean

// Running dev servers can reload source before they pick up a new build define.
export const ORCA_CLOUD_ENABLED =
  typeof CMB_ORCA_CLOUD_ENABLED === 'boolean' && CMB_ORCA_CLOUD_ENABLED
