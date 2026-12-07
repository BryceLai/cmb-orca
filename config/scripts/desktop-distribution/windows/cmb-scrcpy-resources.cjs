const { createHash } = require('node:crypto')
const {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} = require('node:fs')
const { createRequire } = require('node:module')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { unzipSync } = require('fflate')
const {
  describePeMachine,
  PE_MACHINE,
  readPeMachine
} = require('../../native-build/windows/windows-pe-machine.cjs')
const release = require('../../../../src/shared/emulator/scrcpy-server-release.json')

const serverAsset = `scrcpy-server-v${release.version}`
const licenseAsset = 'scrcpy-LICENSE.txt'
const resources = [
  { asset: serverAsset, filename: `${serverAsset}.jar`, sha256: release.sha256 },
  { asset: licenseAsset, filename: 'LICENSE.txt', sha256: release.licenseSha256 }
]

function verifyResource(bytes, location, sha256) {
  if (!bytes) {
    throw new Error(`Missing ${location}`)
  }
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error(`SHA-256 mismatch for ${location}`)
  }
}

function packageCmbScrcpyResources(resourcesDir, assetsDir) {
  const destination = join(resourcesDir, 'scrcpy')
  mkdirSync(destination, { recursive: true })
  for (const { asset, filename, sha256 } of resources) {
    const packaged = join(destination, filename)
    copyFileSync(join(assetsDir, asset), packaged)
    verifyResource(readFileSync(packaged), packaged, sha256)
  }
}

function verifyDesktopPackage(executable, archive, expectedVersion) {
  if (!executable || !archive) {
    throw new Error('CMB desktop ZIP must contain root Orca.exe and resources/app.asar')
  }
  const directory = mkdtempSync(join(tmpdir(), 'orca-cmb-package-'))
  try {
    const executablePath = join(directory, 'Orca.exe')
    writeFileSync(executablePath, executable)
    const machine = readPeMachine(executablePath)
    if (machine !== PE_MACHINE.x64) {
      throw new Error(`Expected AMD64 Orca.exe, found ${describePeMachine(machine)}`)
    }

    const requireFromBuilder = createRequire(require.resolve('electron-builder/package.json'))
    const requireFromLib = createRequire(requireFromBuilder.resolve('app-builder-lib/package.json'))
    const { extractFile } = requireFromLib('@electron/asar')
    const archivePath = join(directory, 'app.asar')
    writeFileSync(archivePath, archive)
    const metadata = JSON.parse(extractFile(archivePath, 'package.json', false).toString('utf8'))
    if (metadata?.name !== 'orca' || metadata.cmbOfflineWindowsDesktop !== true) {
      throw new Error('Expected Orca CMB offline package metadata in resources/app.asar')
    }
    if (metadata.version !== expectedVersion) {
      throw new Error(
        `Desktop version mismatch: expected ${expectedVersion}, found ${metadata.version}`
      )
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

function verifyPortableZip(zipPath, expectedVersion) {
  const expected = new Set(resources.map(({ filename }) => `resources/scrcpy/${filename}`))
  if (expectedVersion !== undefined) {
    expected.add('Orca.exe')
    expected.add('resources/app.asar')
  }
  const entries = new Map()
  const contents = unzipSync(readFileSync(zipPath), {
    filter({ name }) {
      const path = name.replace(/^\.\//, '')
      if (!expected.has(path)) {
        return false
      }
      if (entries.has(path)) {
        throw new Error(`Duplicate ${path} in ${zipPath}`)
      }
      entries.set(path, name)
      return true
    }
  })
  for (const { filename, sha256 } of resources) {
    const path = `resources/scrcpy/${filename}`
    verifyResource(contents[entries.get(path)], `${path} in ${zipPath}`, sha256)
  }
  if (expectedVersion !== undefined) {
    verifyDesktopPackage(
      contents[entries.get('Orca.exe')],
      contents[entries.get('resources/app.asar')],
      expectedVersion
    )
  }
}

if (require.main === module) {
  const zipPath = process.argv[2]
  if (!zipPath) {
    throw new Error('Usage: node cmb-scrcpy-resources.cjs <CMB Windows x64 portable ZIP>')
  }
  verifyPortableZip(zipPath)
  console.log(`Verified scrcpy ${release.version} and license in ${zipPath}`)
}

module.exports = { packageCmbScrcpyResources, verifyPortableZip }
