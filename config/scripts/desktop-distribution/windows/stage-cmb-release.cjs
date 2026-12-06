const { createHash } = require('node:crypto')
const { constants, createReadStream, lstatSync } = require('node:fs')
const { copyFile, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises')
const { basename, dirname, join, resolve } = require('node:path')
const { parseArgs } = require('node:util')
const { verifyPortableZip } = require('./cmb-scrcpy-resources.cjs')
const resources = require('./cmb-release-resources.json')
const scrcpy = require('../../../../src/shared/emulator/scrcpy-server-release.json')

const platform = 'windows-x64'

async function stageArtifact(input, staging, artifact) {
  const destination = join(staging, artifact.file)
  await copyFile(input, destination, constants.COPYFILE_EXCL)
  const hash = createHash('sha256')
  let sizeBytes = 0
  for await (const chunk of createReadStream(destination)) {
    hash.update(chunk)
    sizeBytes += chunk.length
  }
  if (hash.digest('hex') !== artifact.sha256) {
    throw new Error(`SHA-256 mismatch for ${input}`)
  }
  await writeFile(`${destination}.sha256`, `${artifact.sha256}  ${artifact.file}\n`)
  return { ...artifact, platform, sizeBytes }
}

async function main() {
  const { values } = parseArgs({
    options: {
      'desktop-zip': { type: 'string' },
      'build-receipt': { type: 'string' },
      'desktop-version': { type: 'string' },
      'build-evidence': { type: 'string' },
      resources: { type: 'string' },
      output: { type: 'string' }
    }
  })
  const desktopZip = values['desktop-zip']
  const buildReceipt = values['build-receipt']
  const desktopVersion = values['desktop-version']
  const inputResources = values.resources
  if (!desktopZip || !buildReceipt || !desktopVersion || !inputResources || !values.output) {
    throw new Error(
      'Usage: node stage-cmb-release.cjs --desktop-zip <ZIP> --build-receipt <JSON> ' +
        '--desktop-version <version> --resources <directory> --output <new directory> ' +
        '[--build-evidence <URL>]'
    )
  }

  const buildReceiptBytes = await readFile(buildReceipt)
  const build = JSON.parse(buildReceiptBytes.toString('utf8').replace(/^\uFEFF/, ''))
  if (
    !/^[a-f\d]{40}$/i.test(build?.source) ||
    !/^[a-f\d]{64}$/i.test(build?.sha256) ||
    !Number.isSafeInteger(build?.sizeBytes) ||
    build.sizeBytes <= 0 ||
    !/^electron-v[\d.]+(?:-[\w.]+)?-win32-x64\.zip$/.test(build?.electronZip) ||
    !/^[a-f\d]{64}$/i.test(build?.electronSha256)
  ) {
    throw new Error(`Invalid Windows x64 build receipt: ${buildReceipt}`)
  }

  const output = resolve(values.output)
  if (lstatSync(output, { throwIfNoEntry: false })) {
    throw new Error(`Output already exists: ${output}`)
  }

  const staging = await mkdtemp(join(dirname(output), `.${basename(output)}-`))
  try {
    const desktop = await stageArtifact(desktopZip, staging, {
      id: 'desktop',
      file: 'cmb-orca-win-x64-portable.zip',
      version: desktopVersion,
      sourceCommit: build.source.toLowerCase(),
      sha256: build.sha256.toLowerCase(),
      scrcpy,
      instructions: 'Extract the full ZIP to a writable local directory and run Orca.exe.'
    })
    if (desktop.sizeBytes !== build.sizeBytes) {
      throw new Error(`Size mismatch for ${desktopZip}`)
    }
    verifyPortableZip(join(staging, desktop.file), desktopVersion)

    const artifacts = [desktop]
    for (const artifact of resources) {
      artifacts.push(await stageArtifact(join(inputResources, artifact.file), staging, artifact))
    }
    const receipt = {
      schemaVersion: 1,
      artifacts,
      desktopBuild: {
        receipt: 'build-verification.json',
        artifactName: basename(desktopZip),
        evidence: values['build-evidence']
      }
    }
    await writeFile(join(staging, receipt.desktopBuild.receipt), buildReceiptBytes)
    await writeFile(join(staging, 'release-receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`)
    await rename(staging, output)
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
  console.log(`Staged CMB Windows x64 release in ${output}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
