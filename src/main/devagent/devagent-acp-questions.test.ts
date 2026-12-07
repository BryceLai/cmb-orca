import { expect, it } from 'vitest'
import { RequestPermissionResponseSchema } from '../acp/generated/acp-protocol.generated'
import { AcpScriptedAgent } from '../acp/process/testing/acp-scripted-agent.test-support'
import { AcpSessionRuntime } from '../acp/protocol/acp-session-runtime'
import { translateAcpRequest } from '../acp/requests/acp-timeline-requests'
import { AcpTimelineOwnership } from '../acp/timeline/acp-timeline-ownership'
import { DEVAGENT_LAUNCH_SPEC } from './devagent-acp-launch-spec'

const questions = [
  {
    question: 'Pick a color',
    header: 'Color',
    multiSelect: false,
    options: [{ label: 'Blue' }, { label: 'Green' }]
  },
  {
    question: 'Pick shapes',
    header: 'Shape',
    multiSelect: true,
    options: [{ label: 'Circle', description: 'Round' }, { label: 'Square' }]
  }
]

it.each([
  ['Qwen metadata', { _meta: { qwenInteractionKind: 'user_question', qwenQuestions: questions } }],
  ['DevAgent raw input', { rawInput: { questions } }]
])('presents both questions from %s and returns DevAgent answers', async (_form, payload) => {
  const { dialect } = DEVAGENT_LAUNCH_SPEC
  const sessionId = 'devagent-chat'
  const tools = new AcpTimelineOwnership(dialect).tools
  const agent = new AcpScriptedAgent()
  const connection = new AcpSessionRuntime(agent.stdout, agent.stdin, {
    onPermission: (params, { id }) => {
      const { presentation } = translateAcpRequest(
        'session/request_permission',
        params,
        String(id),
        {
          sessionId,
          dialect,
          tools
        }
      )
      expect(presentation?.body).toMatchObject({
        kind: 'question',
        questions: [
          { question: 'Pick a color', options: [{ label: 'Blue' }, { label: 'Green' }] },
          {
            question: 'Pick shapes',
            multiSelect: true,
            options: [{ label: 'Circle' }, { label: 'Square' }]
          }
        ]
      })
      return RequestPermissionResponseSchema.parse(
        presentation?.reply({
          kind: 'answers',
          answers: [
            { questionId: '0', optionIds: ['o2'] },
            { questionId: '1', optionIds: ['o1', 'o2'] }
          ]
        })
      )
    }
  })
  agent.on('initialize', (frame) => agent.reply(frame, { protocolVersion: 1 }))
  agent.on('session/new', (frame) => agent.reply(frame, { sessionId }))
  try {
    await connection.start({ cwd: process.cwd(), mcpServers: [] })
    const reply = await agent.request(1, 'session/request_permission', {
      sessionId,
      options: [
        { kind: 'allow_once', name: 'Submit', optionId: 'proceed_once' },
        { kind: 'reject_once', name: 'Cancel', optionId: 'cancel' }
      ],
      toolCall: { toolCallId: 'ask', title: 'Ask user 2 questions', ...payload }
    })
    expect(reply.result).toEqual({
      outcome: { outcome: 'selected', optionId: 'proceed_once' },
      answers: { '0': 'Green', '1': 'Circle, Square' }
    })
  } finally {
    connection.close()
    agent.close()
  }
})
