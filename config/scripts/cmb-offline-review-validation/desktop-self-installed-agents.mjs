import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(resolve('package.json'))
const { _electron: electron, expect } = require('@stablyai/playwright-test')
const directory = resolve(process.argv[2])
const fixture = realpathSync.native(mkdtempSync(join(tmpdir(), 'orca-self-installed-agents-')))
const profile = join(fixture, 'profile')
const home = join(fixture, 'home')
mkdirSync(profile)
mkdirSync(home)
writeFileSync(join(profile, 'orca-data.json'), JSON.stringify({
  onboarding: { flowVersion: 4, closedAt: 1, outcome: 'completed', lastCompletedStep: 5 },
  settings: { uiLanguage: 'en' }
}))
const env = {
  ...process.env, HOME: home, USERPROFILE: home,
  ORCA_BACKGROUND_LAUNCH: '1', ORCA_E2E_HEADLESS: '1', ORCA_E2E_USER_DATA_DIR: profile,
  ORCA_E2E_HOME_DIR: home, ORCA_USER_DATA_PATH: profile
}
delete env.ELECTRON_RUN_AS_NODE
const desktop = await electron.launch({ executablePath: join(directory, 'Orca.exe'), cwd: directory, env, timeout: 60000 })
const child = desktop.process()
let result = 0
try {
  const page = await desktop.firstWindow({ timeout: 60000 })
  page.setDefaultTimeout(20000)
  await page.waitForFunction(() => Boolean(window.api?.runtime))
  const capability = await page.evaluate(() => window.api.runtime.call({ method: 'agentSession.agents', params: {} }))
  assert.equal(capability.ok, true, JSON.stringify(capability))
  const ids = capability.result.agents.map(({ agent }) => agent)
  for (const id of ['pi', 'qwen-code', 'kimi', 'dsh']) assert(ids.includes(id), id)
  const installed = await page.evaluate(() => window.api.preflight.detectAgents({ userInitiated: true }))
  assert(!installed.some(id => ['pi', 'qwen-code', 'kimi', 'dsh'].includes(id)), JSON.stringify(installed))
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('ui:openSettings'))
  await page.getByRole('button', { name: 'Agents', exact: true }).first().click()
  await expect(page.locator('[data-agent-inventory-state="ready"]')).toBeVisible({ timeout: 30000 })
  console.log(JSON.stringify({ registered: ids, installedAgents: installed }))
} catch (error) {
  console.error(error)
  result = 1
} finally {
  let deadline
  try {
    await Promise.race([desktop.close(), new Promise((_, reject) => {
      deadline = setTimeout(() => reject(new Error('Orca quit timeout')), 8000)
    })])
  } catch {
    if (child.exitCode === null) {
      try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }) } catch {}
    }
  } finally {
    clearTimeout(deadline)
  }
}
process.exit(result)
