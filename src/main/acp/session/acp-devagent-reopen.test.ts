import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AgentSessionProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import { agentSessionProviderHandleKey } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { afterEach, expect, it } from 'vitest'
import { QWEN_CODE_LAUNCH_SPEC } from '../../qwen-code/qwen-code-acp-launch-spec'
import { DEVAGENT_LAUNCH_SPEC } from '../../devagent/devagent-acp-launch-spec'
import { createQueuedMessageTestRig } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { HOST_TEST_SESSION } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { eventually } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { StructuredAgentRegistry } from '../../native-chat/agent-session-wire/providers/structured-agent-registry'
import { StructuredAgentSessionAdapterRouter } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-router'
import { createAcpAgentConnection } from '../process/acp-agent-connection'
import type { AcpStructuredLaunch } from '../launch/acp-structured-launch-resolution'
import { acpStructuredAgentDefinition } from './acp-structured-agent-definitions'
import { AcpStructuredSessionAdapter } from './acp-structured-session-adapter'

const SESSION = 'saved-devagent-session'
const CLI = `
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs')
const { createInterface } = require('node:readline')
const [behavior, sessionId] = process.argv.slice(1)
const send = (frame) => console.log(JSON.stringify({ jsonrpc: '2.0', ...frame }))
const chunk = (role, text) => send({
  method: 'session/update',
  params: { sessionId, update: { sessionUpdate: role + '_message_chunk', content: { type: 'text', text } } }
})
let active = false
let cwd
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line)
  const reply = (result) => send({ id, result })
  const fail = (code, message, data) => send({ id, error: { code, message, data } })
  if (['session/new', 'session/load', 'session/resume'].includes(method)) {
    appendFileSync('opens.txt', method + '\\n')
  }
  switch (method) {
    case 'initialize':
      return reply({ protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } })
    case 'session/new':
      active = true
      cwd = params.cwd
      return reply({ sessionId: behavior === 'new' ? sessionId : 'replacement' })
    case 'session/load': {
      if (behavior === 'missing') {
        return fail(-32601, 'Method not found', { details: 'DevAgent does not implement session/load' })
      }
      const saved = JSON.parse(readFileSync('context.json', 'utf8'))
      if (saved.cwd !== params.cwd || saved.sessionId !== params.sessionId) {
        return fail(-32002, 'Session not found at the requested cwd')
      }
      chunk('user', saved.prompt)
      chunk('agent', 'Stored: ' + saved.prompt)
      active = true
      if (behavior === 'foreign-update' || behavior === 'early-foreign-update') {
        if (behavior === 'foreign-update') {
          reply({ models: { currentModelId: 'ultra(cmb-oauth)', availableModels: [] } })
        }
        send({
          method: 'session/update',
          params: { sessionId, update: {
            sessionUpdate: 'config_option_update',
            configOptions: [{
              type: 'select', id: 'model', name: 'Model',
              currentValue: 'coder-model(qwen-oauth)', options: []
            }]
          } }
        })
        if (behavior === 'early-foreign-update') {
          reply({})
        }
        return
      }
      return reply(behavior === 'wrong-id' ? { sessionId: 'replacement' } : {})
    }
    case 'session/set_config_option':
      return reply({
        configOptions: [{
          type: 'select',
          id: params.configId,
          name: 'Permission mode',
          category: 'mode',
          currentValue: params.value,
          options: [{ value: params.value, name: params.value }]
        }]
      })
    case 'session/prompt': {
      if (behavior === 'foreign-update' || behavior === 'early-foreign-update') {
        appendFileSync('opens.txt', 'session/prompt\\n')
      }
      if (!active || params.sessionId !== sessionId) {
        return fail(-32602, 'No original session')
      }
      if (behavior === 'new') {
        const prompt = params.prompt[0].text
        writeFileSync('context.json', JSON.stringify({ sessionId, cwd, prompt }))
        chunk('agent', 'Stored: ' + prompt)
      } else {
        const saved = JSON.parse(readFileSync('context.json', 'utf8'))
        chunk('agent', 'Remembered: ' + saved.prompt)
      }
      return reply({ stopReason: 'end_turn' })
    }
    default:
      return fail(-32601, 'Unexpected method ' + method)
  }
})
`

let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  cleanup = async () => {}
})

async function openChat(
  behavior: 'load' | 'missing' | 'wrong-id' | 'foreign-update' | 'early-foreign-update',
  spec = DEVAGENT_LAUNCH_SPEC
) {
  const cwd = await mkdtemp(join(tmpdir(), 'orca-devagent-reopen-'))
  const processes: ReturnType<typeof createAcpAgentConnection>[] = []
  const launch = (handle: AgentSessionProviderHandle | null): AcpStructuredLaunch => ({
    spec,
    command: process.execPath,
    prefixArgs: [],
    args: ['-e', CLI, handle ? behavior : 'new', SESSION],
    cwd:
      !handle && process.platform === 'win32' && spec.agent === 'devagent'
        ? cwd.replaceAll('\\', '/')
        : cwd,
    env: {},
    envToDelete: [],
    fullAccess: false,
    resume: handle
      ? {
          sessionId: handle.nativeId,
          key: agentSessionProviderHandleKey(handle),
          mayBeUnsaved: async () => false,
          lossKeys: []
        }
      : null
  })
  let eventHost: Awaited<ReturnType<typeof createQueuedMessageTestRig>>['host'] | undefined
  const adapter = new AcpStructuredSessionAdapter({
    spec,
    resolveLaunch: async ({ identity }) => launch(identity.providerHandle),
    readLaunch: async (identity) => launch(identity.providerHandle),
    dataDirectory: cwd,
    connect: (input, options) => {
      const connection = createAcpAgentConnection(input, options)
      processes.push(connection)
      return connection
    },
    onEvent: (event) => eventHost?.handleAdapterEvent(event)
  })
  const registry = new StructuredAgentRegistry([
    { definition: acpStructuredAgentDefinition(spec), adapter }
  ])
  const router = new StructuredAgentSessionAdapterRouter(registry, () => adapter.closeAll())
  const rig = await createQueuedMessageTestRig({
    attach: {
      agent: spec.agent,
      provider: spec.agent,
      providerHandle: undefined,
      accountHome: {
        variable: spec.agent === 'devagent' ? 'DEVAGENT_HOME' : 'QWEN_HOME',
        path: cwd
      }
    },
    hostDeps: { agents: registry, adapter: router }
  })
  eventHost = rig.host
  cleanup = async () => {
    await router.closeAll()
    await rig.dispose()
    await rm(cwd, { recursive: true, force: true })
  }
  const texts = async () => {
    const reply = await rig.host.history({ sessionId: HOST_TEST_SESSION, direction: 'tail' })
    if (!reply.ok) {
      throw new Error('History request refused')
    }
    return reply.page.items.flatMap(({ body }) =>
      body.kind === 'message'
        ? body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
        : []
    )
  }
  expect(await rig.send('the code word is sesame').result).toMatchObject({ ok: true })
  await eventually(async () => expect(await texts()).toContain('Stored: the code word is sesame'))
  await eventually(async () => {
    await rig.host.releaseIdleSession(HOST_TEST_SESSION, true)
    expect(processes[0]?.exited).toBe(true)
  })
  await rig.restartHostProcess()
  eventHost = rig.host
  return {
    rig,
    texts,
    processes,
    openMethods: async () => (await readFile(join(cwd, 'opens.txt'), 'utf8')).trim().split('\n')
  }
}

it.each([
  ['missing', 'Method not found', 'DevAgent does not implement session/load'],
  ['wrong-id', 'ACP reopen returned a different session ID', 'replacement']
] as const)(
  'keeps the original DevAgent handle after a %s load failure',
  async (behavior, message, detail) => {
    const { rig, openMethods } = await openChat(behavior)
    const followUp = rig.send('Continue')
    expect(await followUp.result).toMatchObject({ ok: true })
    await eventually(async () => {
      const submission = await rig.submission(followUp.id)
      expect(submission).toMatchObject({ dispatchState: 'rejected' })
      expect(JSON.stringify(submission?.rejection)).toContain(message)
      expect(JSON.stringify(submission?.rejection)).toContain(detail)
    })
    expect(await openMethods()).toEqual(['session/new', 'session/load'])
    expect(
      rig.store
        .getRecord(HOST_TEST_SESSION)
        ?.providerHandleChain.map((link) => link.handle.nativeId)
    ).toEqual(['saved-devagent-session'])
  }
)

it.each([DEVAGENT_LAUNCH_SPEC, QWEN_CODE_LAUNCH_SPEC])(
  'reopens $agent via load in a fresh process and keeps replay out of the saved transcript',
  async (spec) => {
    const { rig, texts, processes, openMethods } = await openChat('load', spec)
    expect(await rig.send('Continue').result).toMatchObject({ ok: true })
    await eventually(async () => {
      const messages = await texts()
      expect(messages.filter((text) => text === 'the code word is sesame')).toHaveLength(1)
      expect(messages.filter((text) => text === 'Stored: the code word is sesame')).toHaveLength(1)
      expect(
        messages.filter((text) => text === 'Remembered: the code word is sesame')
      ).toHaveLength(1)
    })
    expect(processes).toHaveLength(2)
    expect(await openMethods()).toEqual(['session/new', 'session/load'])
    expect(
      rig.store.getRecord(HOST_TEST_SESSION)?.providerHandleChain.at(-1)?.handle
    ).toMatchObject({ agent: spec.agent, nativeId: 'saved-devagent-session' })
  }
)

it('normalizes equivalent Windows DevAgent cwd spellings on the execution host', () => {
  const sessionCwd = DEVAGENT_LAUNCH_SPEC.dialect.sessionCwd!
  expect(sessionCwd('C:/Repo With Spaces/project/', 'win32')).toBe('C:\\Repo With Spaces\\project')
  expect(sessionCwd('C:\\Repo With Spaces\\project', 'win32')).toBe('C:\\Repo With Spaces\\project')
  expect(sessionCwd('C:/', 'win32')).toBe('C:\\')
  expect(sessionCwd('//server/share/', 'win32')).toBe('\\\\server\\share\\')
  expect(sessionCwd('/home/dev/project', 'linux')).toBe('/home/dev/project')
})

it.each(['foreign-update', 'early-foreign-update'] as const)(
  'blocks a DevAgent prompt after a %s backend report',
  async (behavior) => {
    const { rig, openMethods } = await openChat(behavior)
    const followUp = rig.send('Continue')
    await followUp.result
    await eventually(async () => {
      expect(await rig.submission(followUp.id)).toMatchObject({ dispatchState: 'rejected' })
    })
    expect(await openMethods()).toEqual(['session/new', 'session/load'])
  }
)
