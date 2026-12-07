import { expect, it, vi } from 'vitest'
import type { SessionConfigOption } from '../generated/acp-protocol.generated'
import type { AcpStructuredSession } from '../session/acp-structured-session-contract'
import { applyAcpMessageOptions } from '../turns/acp-message-execution-options'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { restorableAcpSession, type AcpKeptAgent } from '../process/acp-kept-agent-state'
import { AcpScriptedAgent } from '../process/testing/acp-scripted-agent.test-support'
import { AcpSessionRuntime } from '../protocol/acp-session-runtime'
import { AcpAuthRequiredError } from '../transport/acp-errors'
import { applyAcpSessionOption, writeAcpSessionOption } from './acp-session-option-write'
import { AcpStructuredOptions } from './acp-structured-options'

const ultra = 'ultra(cmb-oauth)'
const pro = 'pro(cmb-oauth)'
const other = 'coder-model(qwen-oauth)'

function modelOption(currentValue: string): SessionConfigOption {
  return { id: 'model', name: 'Model', type: 'select', currentValue, options: [] }
}

function updateOptions(
  agent: AcpScriptedAgent,
  sessionId: string,
  configOptions: SessionConfigOption[]
) {
  agent.notify('session/update', {
    sessionId,
    update: { sessionUpdate: 'config_option_update', configOptions }
  })
}

it('writes only advertised CMB tiers through the legacy ACP model setter', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const spec = acpLaunchSpecFor('devagent')!
  const options = new AcpStructuredOptions(spec.dialect)
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin, {
    sessionModelPolicy: spec.dialect.sessionModelPolicy
  })
  agent.on('initialize', (frame) => agent.reply(frame, { protocolVersion: 1 }))
  agent.on('session/new', (frame) =>
    agent.reply(frame, {
      sessionId: 'devagent-session',
      models: {
        currentModelId: ultra,
        availableModels: [
          { modelId: other, name: 'Qwen' },
          { modelId: ultra, name: 'Ultra' },
          { modelId: pro, name: 'Pro' },
          { modelId: 'old(cmb-oauth)', name: 'Old' }
        ]
      }
    })
  )
  let publishesModel = false
  agent.on('session/set_model', (frame) => {
    agent.reply(frame, {})
    if (publishesModel) {
      setTimeout(() => updateOptions(agent, 'devagent-session', [modelOption(pro)]), 750)
    }
  })
  connection.subscribe((event) => {
    if (
      event.kind === 'known' &&
      event.notification.update.sessionUpdate === 'config_option_update'
    ) {
      options.adoptConfigOptions(event.notification.update.configOptions)
    }
  })
  const pick = (value: string, timeoutMs = 2_000) =>
    applyAcpSessionOption(
      { spec, options, connection },
      { key: 'model', value },
      { agent: 'devagent', timeoutMs }
    )
  try {
    const started = await connection.start({ cwd: process.cwd(), mcpServers: [] })
    options.adoptSession(started.response, 'new')
    expect(options.read().current.model).toBe(ultra)
    expect(options.read().models.map(({ id }) => id)).toEqual([ultra, pro])
    for (const rejected of [other, 'old(cmb-oauth)', 'fast(cmb-oauth)']) {
      await expect(pick(rejected)).rejects.toThrow(/CMB/)
    }
    const unconfirmed = expect(pick(pro, 100)).rejects.toMatchObject({
      name: 'AgentSessionOptionRejectedError'
    })
    await vi.advanceTimersByTimeAsync(100)
    await unconfirmed
    expect(options.read().current.model).toBe(ultra)
    publishesModel = true
    const confirmed = expect(pick(pro)).resolves.toEqual({ model: pro })
    await vi.advanceTimersByTimeAsync(750)
    await confirmed
    expect(
      agent.frames.flatMap(({ method, params }) => (method === 'session/set_model' ? [params] : []))
    ).toEqual([
      { sessionId: 'devagent-session', modelId: pro },
      { sessionId: 'devagent-session', modelId: pro }
    ])
  } finally {
    connection.close()
    agent.close()
    vi.useRealTimers()
  }
})

it('reopening a DevAgent chat preserves the CLI model and only writes CMB choices in its latest config menu', async () => {
  const spec = acpLaunchSpecFor('devagent')!
  const options = new AcpStructuredOptions(spec.dialect)
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin, {
    sessionModelPolicy: spec.dialect.sessionModelPolicy
  })
  const sessionId = 'existing-devagent-session'
  const menu = (currentValue: string, values: string[]): SessionConfigOption[] => [
    {
      id: 'model-tier',
      category: 'model',
      name: 'Model',
      type: 'select',
      currentValue,
      options: [
        {
          group: 'models',
          name: 'Models',
          options: values.map((value) => ({ value, name: value }))
        }
      ]
    }
  ]
  agent.on('initialize', (frame) =>
    agent.reply(frame, { protocolVersion: 1, agentCapabilities: { loadSession: true } })
  )
  agent.on('session/load', (frame) =>
    agent.reply(frame, {
      models: {
        currentModelId: ultra,
        availableModels: [{ modelId: pro, name: 'Stale legacy catalog' }]
      },
      configOptions: menu(ultra, [other])
    })
  )
  agent.on('session/prompt', (frame) => agent.reply(frame, { stopReason: 'end_turn' }))
  const bound = { agent: 'devagent', timeoutMs: 2_000 }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: option application reads only spec and options
  const session = { spec, options } as AcpStructuredSession
  const pick = (key: string, value: string) =>
    applyAcpSessionOption({ spec, options, connection }, { key, value }, bound)
  const updateMenu = (current: string, values: string[]) =>
    agent.notify('session/update', {
      sessionId,
      update: { sessionUpdate: 'config_option_update', configOptions: menu(current, values) }
    })
  connection.subscribe((event) => {
    if (
      event.kind === 'known' &&
      event.notification.update.sessionUpdate === 'config_option_update'
    ) {
      options.adoptConfigOptions(event.notification.update.configOptions)
    }
  })
  try {
    const started = await connection.start({
      cwd: process.cwd(),
      mcpServers: [],
      sessionId
    })
    options.adoptSession(started.response, 'loaded')
    expect(options.read().current.model).toBe(ultra)
    expect(options.read().models).toEqual([])
    await expect(
      applyAcpMessageOptions(session, { model: other }, pick, () => true)
    ).rejects.toMatchObject({ name: 'AgentSessionOptionRejectedError' })
    const saved = spec.dialect.listedSelection!({ model: other }, options.read().models)
    await expect(
      applyAcpMessageOptions(session, saved ?? undefined, pick, () => true)
    ).resolves.toBe(true)
    await connection.prompt([{ type: 'text', text: 'Continue the chat' }])
    expect(agent.frames.map(({ method }) => method)).toEqual([
      'initialize',
      'session/load',
      'session/prompt'
    ])

    updateMenu(ultra, [ultra, pro, other])
    expect(options.read().models.map(({ id }) => id)).toEqual([ultra, pro])
    const pending = pick('model', pro)
    updateMenu(ultra, [other])
    await expect(pending).rejects.toThrow(/CMB/)
    await expect(pick('model', other)).rejects.toThrow(/CMB/)
    await expect(
      writeAcpSessionOption(
        connection,
        options,
        { method: 'config', configId: 'model-tier', value: other },
        { ...bound, key: 'model', value: other }
      )
    ).rejects.toThrow(/CMB/)
    expect(options.read().current.model).toBe(ultra)

    updateMenu(ultra, [ultra, pro, other])
    let current = ultra
    agent.on('session/set_config_option', (frame) =>
      agent.reply(frame, { configOptions: menu(current, [ultra, pro, other]) })
    )
    await expect(pick('model', pro)).rejects.toThrow(/confirm/)
    expect(options.read().current.model).toBe(ultra)

    current = pro
    await expect(pick('model', pro)).resolves.toEqual({ model: pro })
    expect(agent.frames.slice(3).map(({ method, params }) => ({ method, params }))).toEqual([
      {
        method: 'session/set_config_option',
        params: { sessionId, configId: 'model-tier', value: pro }
      },
      {
        method: 'session/set_config_option',
        params: { sessionId, configId: 'model-tier', value: pro }
      }
    ])

    const mode: SessionConfigOption = {
      id: 'mode',
      name: 'Mode',
      category: 'mode',
      type: 'select',
      currentValue: 'plan',
      options: [{ value: 'plan', name: 'Plan' }]
    }
    agent.on('session/set_config_option', (frame) => agent.reply(frame, { configOptions: [mode] }))
    await expect(
      writeAcpSessionOption(
        connection,
        options,
        { method: 'config', configId: 'mode', value: 'plan' },
        { ...bound, key: 'interactionMode', value: 'plan' }
      )
    ).resolves.toBeUndefined()
    expect(options.configOptions).toContainEqual(mode)
  } finally {
    connection.close()
    agent.close()
  }
})

async function withDevAgentPrompt(
  legacy: string | undefined,
  config: string | undefined,
  verify: (
    connection: AcpSessionRuntime,
    agent: AcpScriptedAgent,
    sessionId: string
  ) => Promise<void>
): Promise<void> {
  const spec = acpLaunchSpecFor('devagent')!
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin, {
    sessionModelPolicy: spec.dialect.sessionModelPolicy
  })
  const sessionId = 'devagent-session'
  agent.on('initialize', (frame) => agent.reply(frame, { protocolVersion: 1 }))
  agent.on('session/new', (frame) =>
    agent.reply(frame, {
      sessionId,
      ...(legacy ? { models: { currentModelId: legacy, availableModels: [] } } : {}),
      ...(config ? { configOptions: [modelOption(config)] } : {})
    })
  )
  agent.on('session/prompt', (frame) => agent.reply(frame, { stopReason: 'end_turn' }))
  try {
    await connection.start({ cwd: process.cwd(), mcpServers: [] })
    await verify(connection, agent, sessionId)
  } finally {
    connection.close()
    agent.close()
  }
}

it('blocks a prompt when the raw DevAgent backends disagree', () =>
  withDevAgentPrompt(other, ultra, async (connection, agent) => {
    await expect(connection.prompt([{ type: 'text', text: 'Continue' }])).rejects.toBeInstanceOf(
      AcpAuthRequiredError
    )
    expect(agent.frames.filter(({ method }) => method === 'session/prompt')).toHaveLength(0)
  }))

it.each([ultra, undefined])(
  'allows the DevAgent default until a foreign report arrives (%s)',
  (legacy) =>
    withDevAgentPrompt(legacy, undefined, async (connection, agent, sessionId) => {
      const send = () => connection.prompt([{ type: 'text', text: 'Continue' }])
      await expect(send()).resolves.toMatchObject({ stopReason: 'end_turn' })
      updateOptions(agent, sessionId, [modelOption(other)])
      updateOptions(agent, sessionId, [modelOption('unqualified-model')])
      updateOptions(agent, sessionId, [])
      await expect(send()).rejects.toBeInstanceOf(AcpAuthRequiredError)
      expect(agent.frames.filter(({ method }) => method === 'session/prompt')).toHaveLength(1)
    })
)

it('restores CLI model evidence rather than an old kept DevAgent model request', () => {
  const kept: AcpKeptAgent = {
    requestFloor: 3,
    initialize: { protocolVersion: 1 },
    sessionStart: {
      method: 'session/new',
      result: {
        sessionId: 'devagent-session',
        models: { currentModelId: other, availableModels: [] }
      }
    },
    updates: [],
    earlierPromptId: null,
    earlierPromptWhole: false,
    modelId: pro
  }
  expect(
    restorableAcpSession(kept, 'devagent-session', true)?.response.models?.currentModelId
  ).toBe(other)
})
