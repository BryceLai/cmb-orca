import { expect, it } from 'vitest'
import type { SessionConfigOption } from '../generated/acp-protocol.generated'
import type { AcpStructuredSession } from '../session/acp-structured-session-contract'
import { applyAcpMessageOptions } from '../turns/acp-message-execution-options'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { AcpScriptedAgent } from '../process/testing/acp-scripted-agent.test-support'
import { AcpSessionRuntime } from '../protocol/acp-session-runtime'
import { applyAcpSessionOption, writeAcpSessionOption } from './acp-session-option-write'
import { AcpStructuredOptions } from './acp-structured-options'

const ultra = 'ultra(cmb-oauth)'
const pro = 'pro(cmb-oauth)'
const other = 'coder-model(qwen-oauth)'

it('writes only advertised CMB tiers through the legacy ACP model setter', async () => {
  const spec = acpLaunchSpecFor('devagent')!
  const options = new AcpStructuredOptions(spec.dialect)
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin)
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
  agent.on('session/set_model', (frame) => agent.reply(frame, {}))
  const pick = (value: string) =>
    applyAcpSessionOption(
      { spec, options, connection },
      { key: 'model', value },
      { agent: 'devagent', timeoutMs: 2_000 }
    )
  try {
    const started = await connection.start({ cwd: process.cwd(), mcpServers: [] })
    options.adoptSession(started.response, 'new')
    expect(options.read().current.model).toBe(ultra)
    expect(options.read().models.map(({ id }) => id)).toEqual([ultra, pro])
    for (const rejected of [other, 'old(cmb-oauth)', 'fast(cmb-oauth)']) {
      await expect(pick(rejected)).rejects.toThrow(/CMB/)
    }
    await expect(pick(pro)).resolves.toEqual({ model: pro })
    expect(
      agent.frames.flatMap(({ method, params }) => (method === 'session/set_model' ? [params] : []))
    ).toEqual([{ sessionId: 'devagent-session', modelId: pro }])
  } finally {
    connection.close()
    agent.close()
  }
})

it('reopening a DevAgent chat preserves the CLI model and only writes CMB choices in its latest config menu', async () => {
  const spec = acpLaunchSpecFor('devagent')!
  const options = new AcpStructuredOptions(spec.dialect)
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin)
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
    const saved = { model: other }
    await expect(applyAcpMessageOptions(session, saved, pick, () => true)).resolves.toBe(true)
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
  } finally {
    connection.close()
    agent.close()
  }
})
