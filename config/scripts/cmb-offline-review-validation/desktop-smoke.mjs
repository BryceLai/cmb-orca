import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const appDir = resolve(process.argv[2])
const evidence = resolve(process.argv[3])
const assets = process.env.CMB_REVIEW_RESOURCES
const require = createRequire(resolve('package.json'))
const { _electron: electron, expect } = require('@stablyai/playwright-test')
const modelId = 'sense-voice-zh-en-ja-ko-yue'
const agents = ['dsh', 'kimi', 'pi', 'qwen-code']
const registeredAgents = ['devagent', ...agents]
const installs = JSON.parse(readFileSync(join(evidence, 'agent-install-verification.json'), 'utf8'))
const installedAgents = agents.filter(agent =>
  agent === 'dsh' ? installs.installed.dsh && installs.installed['dsh-tui'] :
    installs.installed[agent === 'qwen-code' ? 'qwen' : agent]
)
const fixture = realpathSync.native(mkdtempSync(join(tmpdir(), 'cmb-orca-review-')))
const home = join(fixture, 'home')
const repo = join(fixture, 'git-repo')
const extension = join(fixture, 'extension')
const plugin = join(fixture, 'plugin')
for (const path of [home, repo, extension, plugin]) {
  mkdirSync(path, { recursive: true })
}
function json(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2))
}
json(join(extension, 'manifest.json'), { manifest_version: 3, name: 'Local verification', version: '1.0.0' })
json(join(plugin, 'orca-plugin.json'), {
  manifestVersion: 1, id: 'review', publisher: 'cmb', name: 'Offline review', version: '1.0.0',
  engines: { orca: '>=1.0.0' }, pluginApi: 1, contributes: {}, capabilities: []
})
for (const args of [
  ['init', '-b', 'main'],
  ['-c', 'user.name=Offline CI', '-c', 'user.email=offline-ci@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'fixture'],
  ['remote', 'add', 'origin', 'https://github.com/stablyai/orca.git']
]) {
  execFileSync('git', args, { cwd: repo, windowsHide: true })
}

function audioSample() {
  const wave = readFileSync(join(assets, 'dictation.wav'))
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF')
  let rate
  for (let offset = 12; offset + 8 <= wave.length;) {
    const name = wave.toString('ascii', offset, offset + 4)
    const length = wave.readUInt32LE(offset + 4)
    const data = offset + 8
    if (name === 'fmt ') {
      assert.equal(wave.readUInt16LE(data), 1)
      assert.equal(wave.readUInt16LE(data + 2), 1)
      assert.equal(wave.readUInt16LE(data + 14), 16)
      rate = wave.readUInt32LE(data + 4)
    }
    if (name === 'data') {
      assert(rate)
      return { rate, samples: Array.from({ length: length / 2 }, (_, i) => wave.readInt16LE(data + i * 2) / 32768) }
    }
    offset = data + length + (length % 2)
  }
  throw new Error('Audio has no PCM data')
}

async function screenshot(page, filename) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Emulation.setDeviceMetricsOverride', { width: 1380, height: 1040, deviceScaleFactor: 1, mobile: false })
    const { data } = await session.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(evidence, filename), Buffer.from(data, 'base64'))
  } finally {
    await session.detach()
  }
}

async function exerciseVoice(desktop, page) {
  await page.getByRole('button', { name: 'Voice', exact: true }).first().click()
  const button = page.getByRole('button', { name: 'Import local models', exact: true })
  async function chooseZip(name) {
    await desktop.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
    }, join(assets, name))
    await button.click()
    await expect(button).toBeEnabled({ timeout: 120000 })
  }
  await chooseZip('dictation.zip')
  const ready = () => page.evaluate(async (id) => (
    (await window.api.speech.getModelStates()).find(model => model.id === id)?.status
  ), modelId)
  assert.equal(await ready(), 'ready')
  await screenshot(page, 'cmb-review-voice.png')
  await chooseZip('incomplete.zip')
  await expect(page.getByRole('alert').filter({ hasText: 'Import failed' })).toBeVisible()
  assert.equal(await ready(), 'ready')
  const transcript = await page.evaluate(async ({ rate, samples, model }) => {
    const speech = window.api.speech
    const id = 'review-offline-dictation'
    let finish
    const final = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out waiting for dictation')), 45000)
      finish = (text) => {
        clearTimeout(timeout)
        resolve(text)
      }
    })
    const unsubscribe = speech.onFinalTranscript((event) => {
      if (event.sessionId === id && event.text.trim()) {
        finish(event.text)
      }
    })
    try {
      await speech.startDictation(model, undefined, id)
      const audio = Float32Array.from(samples)
      for (let offset = 0; offset < audio.length; offset += 4096) {
        await speech.feedAudio(audio.subarray(offset, offset + 4096), rate, id)
      }
      await speech.feedAudio(new Float32Array(rate), rate, id)
      await speech.stopDictation(id)
      return await final
    } finally {
      unsubscribe()
    }
  }, { ...audioSample(), model: modelId })
  assert.match(transcript, /local dictation/i)
  return transcript
}

async function run(mode) {
  const profile = join(fixture, mode)
  mkdirSync(profile)
  if (mode === 'upgrade') {
    json(join(profile, 'orca-data.json'), {
      onboarding: { flowVersion: 4, closedAt: 1, outcome: 'completed', lastCompletedStep: 5 },
      settings: { telemetry: { optedIn: true }, uiLanguage: 'en', checkAgentCliUpdates: true, agentStateRulesLiveUpdates: true },
      ui: { contextualToursAutoEligible: false, sidebarVisible: true, worktreeCardsIntroNoticeSeen: true }
    })
  }
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    ORCA_USER_DATA_PATH: profile,
    ORCA_E2E_USER_DATA_DIR: profile,
    ORCA_E2E_HOME_DIR: home,
    ORCA_BACKGROUND_LAUNCH: '1',
    ORCA_E2E_HEADLESS: '1',
    ORCA_INTERNAL_WSL_HOSTS: '1',
    ORCA_TELEMETRY_DISABLED: '0'
  }
  delete env.ELECTRON_RUN_AS_NODE
  const netLogPath = join(fixture, mode + '-netlog.json')
  const desktop = await electron.launch({
    executablePath: join(appDir, 'Orca.exe'),
    args: ['--log-net-log=' + netLogPath, '--net-log-max-size-mb=32'],
    cwd: appDir, env, timeout: 60000
  })
  const child = desktop.process()
  const report = { mode, appPid: child.pid }
  const started = Date.now()
  let page
  try {
    page = await desktop.firstWindow({ timeout: 60000 })
    page.setDefaultTimeout(20000)
    console.log('Orca launched with ' + mode + ' profile')
    await page.waitForFunction(() => Boolean(window.api?.speech))
    if (mode === 'upgrade') {
      await screenshot(page, 'cmb-review-upgrade-start.png')
      const inventory = await page.evaluate(async () => ({
        detected: await window.api.preflight.detectAgents({ userInitiated: true }),
        registered: await window.api.runtime.call({ method: 'agentSession.agents', params: {} })
      }))
      assert.deepEqual(inventory.detected.sort(), installedAgents)
      assert(inventory.registered.ok, JSON.stringify(inventory.registered))
      assert.deepEqual(inventory.registered.result.agents.map(({ agent }) => agent).sort(), registeredAgents)
      report.detectedRealAgents = inventory.detected
      console.log('Identified installed Agents', inventory.detected)
      const stay = page.getByRole('button', { name: 'Stay in terminal' })
      if (await stay.isVisible()) await stay.click()
      await desktop.evaluate(({ BrowserWindow }) => {
        const mainWindow = BrowserWindow.getAllWindows().find(window => !window.isDestroyed())
        if (!mainWindow) throw new Error('No main window')
        mainWindow.webContents.send('ui:openSettings')
      })
      await page.getByRole('button', { name: 'Agents', exact: true }).first().click()
      await expect(page.locator('[data-agent-inventory-state="ready"]').getByText(installedAgents.length + ' detected')).toBeVisible({ timeout: 30000 })
      await screenshot(page, 'cmb-review-agents.png')
      await page.getByRole('button', { name: 'General', exact: true }).first().click()
      await page.locator('#general-cli-skill').getByRole('button', { name: 'Install', exact: true }).click()
      const installed = (name) => {
        try { return readFileSync(join(home, '.agents', 'skills', name, 'SKILL.md'), 'utf8').includes('name: ' + name) }
        catch { return false }
      }
      await expect.poll(() => installed('orca-cli'), { timeout: 15000 }).toBe(true)
      await page.getByRole('button', { name: 'Computer Use', exact: true }).first().click()
      await page.getByRole('button', { name: 'Install', exact: true }).click()
      await expect.poll(() => installed('orca-computer-use'), { timeout: 15000 }).toBe(true)
      report.installedSkills = ['orca-cli', 'orca-computer-use']
      console.log('Installed bundled Skills')
      const teamSkill = join(repo, '.agents', 'skills', 'cmb-offline-team-review')
      mkdirSync(teamSkill, { recursive: true })
      writeFileSync(join(teamSkill, 'SKILL.md'), '---\nname: cmb-offline-team-review\ndescription: Local verification skill\n---\nUse the local fixture.\n')
      const registration = await page.evaluate(path => window.api.repos.add({ path, kind: 'git' }), repo)
      assert(registration.repo, JSON.stringify(registration))
      const discovered = await page.evaluate(cwd => window.api.skills.discover({
        runtime: 'host', cwd, names: ['cmb-offline-team-review'], sourceKinds: ['repo'], refresh: true
      }), registration.repo.path)
      report.discoveredTeamSkill = discovered.skills.some(skill => skill.name === 'cmb-offline-team-review')
      if (!report.discoveredTeamSkill) console.warn('Project Skill discovery missed the fixture', JSON.stringify(discovered.sources))
      console.log('Exercising Voice settings')
      report.transcript = await exerciseVoice(desktop, page)
      console.log('Local speech engine returned a transcript')
      console.log('Exercising local resources and public PR lookup')
      const firstUse = await page.evaluate(async ({ registration, extension, plugin }) => {
        const review = await window.api.gh.prForBranch({
          repoPath: registration.repo.path, repoId: registration.repo.id, branch: 'main', userRefresh: false
        })
        const importedPlugin = await window.api.plugins.install({ kind: 'local-path', path: plugin })
        const importedExtension = await window.api.browser.extensionsLoadUnpacked({ profileId: 'default', directory: extension })
        return { review, importedPlugin, importedExtension }
      }, { registration, extension, plugin })
      assert.equal(firstUse.review, null)
      assert.equal(firstUse.importedPlugin.ok, true, JSON.stringify(firstUse.importedPlugin))
      assert.equal(firstUse.importedExtension.ok, true, JSON.stringify(firstUse.importedExtension))
      report.firstUse = ['public GitHub PR lookup', 'local plugin', 'unpacked browser extension', 'local dictation']
      assert(report.discoveredTeamSkill, 'Project team Skill was not discovered')
    }
    await new Promise((resolve) => setTimeout(resolve, 65000))
    const windows = await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => ({ visible: w.isVisible(), focused: w.isFocused() })))
    assert(windows.length && windows.every(w => !w.visible && !w.focused))
    json(join(evidence, 'desktop-' + mode + '-verification.json'), report)
  } catch (error) {
    report.failure = String(error)
    json(join(evidence, 'desktop-' + mode + '-verification.json'), report)
    if (page && !page.isClosed()) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 65000 - (Date.now() - started))))
      await screenshot(page, 'cmb-review-' + mode + '-failure.png').catch(console.error)
    }
    throw error
  } finally {
    try {
      await desktop.evaluate(async ({ netLog }) => {
        if (netLog.currentlyLogging) await netLog.stopLogging()
      })
    } catch (error) {
      console.warn('Could not flush the Chromium traffic log:', String(error))
    }
    try {
      const log = JSON.parse(readFileSync(netLogPath, 'utf8'))
      const eventTypes = new Map(Object.entries(log.constants.logEventTypes).map(([name, id]) => [id, name]))
      const githubEvents = log.events.flatMap(({ type, params, time, source }) => {
        const destinations = ['url', 'host', 'host_and_port', 'destination', 'address', 'group_id'].flatMap(
          key => typeof params?.[key] === 'string' ? [params[key]] : []
        ).filter(value => /github\.(com|net)|githubusercontent\.com|140\.82\.112\.4/i.test(value))
        return destinations.length ? [{ type: eventTypes.get(type), time, source, destinations: destinations.map(value => value.split(/[?#]/, 1)[0]) }] : []
      })
      json(join(evidence, 'desktop-' + mode + '-github-netlog.json'), githubEvents)
    } catch (error) {
      console.warn('Chromium traffic log could not be summarized:', String(error))
    }
    let deadline
    try {
      await Promise.race([
        desktop.close(),
        new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('Orca did not quit within 8 seconds')), 8000) })
      ])
    } catch (error) {
      console.warn(String(error))
      if (child.exitCode === null) {
        try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }) }
        catch (failure) { console.warn(String(failure)) }
      }
    } finally {
      clearTimeout(deadline)
    }
  }
}

try {
  const mode = process.argv[4]
  assert(['clean', 'upgrade'].includes(mode))
  await run(mode)
  process.exit(0)
} catch (error) {
  console.error(error)
  process.exit(1)
}
