const { createHash } = require('node:crypto')
const { copyFileSync, mkdirSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const { unzipSync } = require('fflate')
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

function verifyPortableZip(zipPath) {
  const expected = new Set(resources.map(({ filename }) => `resources/scrcpy/${filename}`))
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
